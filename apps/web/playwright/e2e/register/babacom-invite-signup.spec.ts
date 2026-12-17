/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import { type APIRequestContext, type Page } from "@playwright/test";

import babacomConfig from "../../../config.babacom.json" with { type: "json" };
import { test, expect } from "../../element-web-test";
import { type HomeserverInstance } from "../../plugins/homeserver";

/**
 * BabaCom friends sign up only with an invite code: a Synapse registration token that the admin creates and can
 * delete. Synapse runs here as on matrix.beidi.games, with `enable_registration` and `registration_requires_token`.
 */
test.use({
    _homeserver: [
        async ({ _homeserver: container }, use) => {
            container.withConfig({ enable_registration: true, registration_requires_token: true });
            await use(container);
        },
        { scope: "worker" },
    ],
    context: async ({ homeserverType, context }, use, testInfo) => {
        testInfo.skip(homeserverType !== "synapse", "registration tokens are a Synapse feature");
        await use(context);
    },
});

const PASSWORD = "totally a great password";
const ADMIN_USERNAME = "inviteadmin";
const ADMIN_PASSWORD = "invite admin password";

/** A username nobody on the shared worker homeserver has used yet. */
function newUsername(prefix: string): string {
    return `${prefix}${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

/**
 * An access token for a server admin, the way Jack holds one on the real server. The admin is created inside the
 * Synapse container with its own `register_new_matrix_user` tool, which uses the shared secret from its config.
 */
async function adminToken(homeserver: HomeserverInstance & { exec(cmd: string[]): Promise<{ output: string }> }) {
    const result = await homeserver.exec([
        "register_new_matrix_user",
        "-c",
        "/data/homeserver.yaml",
        "-u",
        ADMIN_USERNAME,
        "-p",
        ADMIN_PASSWORD,
        "--admin",
        "http://localhost:8008",
    ]);
    // A later test in the same worker finds the admin already there.
    if (!/Success|already taken/i.test(result.output)) throw new Error(`Could not create admin: ${result.output}`);
    return (await homeserver.loginUser(ADMIN_USERNAME, ADMIN_PASSWORD)).accessToken;
}

/** Calls the Synapse admin API as the admin. */
async function adminApi<T>(
    request: APIRequestContext,
    homeserver: HomeserverInstance,
    token: string,
    method: "GET" | "POST" | "DELETE",
    path: string,
    data?: object,
): Promise<{ status: number; body: T }> {
    const res = await request.fetch(`${homeserver.baseUrl}/_synapse/admin${path}`, {
        method,
        headers: { Authorization: `Bearer ${token}` },
        data,
    });
    return { status: res.status(), body: (await res.json()) as T };
}

interface RegistrationToken {
    token: string;
    uses_allowed: number | null;
    pending: number;
    completed: number;
}

/** Creates an invite code, as the admin page will. */
async function createInvite(
    request: APIRequestContext,
    homeserver: HomeserverInstance,
    token: string,
    usesAllowed: number | null,
): Promise<string> {
    const { status, body } = await adminApi<RegistrationToken>(
        request,
        homeserver,
        token,
        "POST",
        "/v1/registration_tokens/new",
        { uses_allowed: usesAllowed },
    );
    expect(status).toBe(200);
    return body.token;
}

/** Whether Synapse has an account for this username. */
async function accountExists(
    request: APIRequestContext,
    homeserver: HomeserverInstance,
    token: string,
    username: string,
): Promise<boolean> {
    const serverName = new URL(homeserver.baseUrl).hostname;
    const { status } = await adminApi(request, homeserver, token, "GET", `/v2/users/@${username}:${serverName}`);
    return status === 200;
}

/**
 * Registers through the client-server API with an invite code, completing every stage Synapse asks for.
 * Used to spend a one-use code before the UI tries it.
 */
async function registerWithInvite(
    request: APIRequestContext,
    homeserver: HomeserverInstance,
    username: string,
    invite: string,
): Promise<void> {
    const url = `${homeserver.baseUrl}/_matrix/client/v3/register`;
    const body = { username, password: PASSWORD, inhibit_login: true };
    let res = await request.post(url, { data: body });
    const session = (await res.json()).session;
    res = await request.post(url, {
        data: { ...body, auth: { type: "m.login.registration_token", token: invite, session } },
    });
    if (res.status() === 401) {
        res = await request.post(url, { data: { ...body, auth: { type: "m.login.dummy", session } } });
    }
    expect(res.status()).toBe(200);
}

/** Fills Element's sign-up form and submits it, which leads to the invite code step. */
async function fillSignUpForm(page: Page, username: string): Promise<void> {
    await page.goto("/#/register");
    await page.getByRole("textbox", { name: "Username", exact: true }).fill(username);
    await page.getByPlaceholder("Password", { exact: true }).fill(PASSWORD);
    await page.getByPlaceholder("Confirm password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Register", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Registration token" })).toBeVisible();
}

/** Enters an invite code on the token step. */
async function submitInvite(page: Page, invite: string): Promise<void> {
    await page.getByRole("textbox", { name: "Registration token" }).fill(invite);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
}

/** Checks that the token step refused the code and kept the user there. */
async function expectRejected(page: Page): Promise<void> {
    await expect(page.getByRole("alert")).toHaveText(
        "This registration token is not valid. It may be mistyped, used up or withdrawn.",
    );
    await expect(page.getByRole("textbox", { name: "Registration token" })).toBeVisible();
    await expect(page).not.toHaveURL(/\/#\/home$/);
}

test.describe("Invite-code sign-up", () => {
    test("a valid invite code signs up and lands in the app", async ({ page, homeserver, request }) => {
        const admin = await adminToken(homeserver);
        const invite = await createInvite(request, homeserver, admin, 1);
        const username = newUsername("friend");

        await fillSignUpForm(page, username);
        await submitInvite(page, invite);

        await expect(page).toHaveURL(/\/#\/home$/);
        await expect(page.getByRole("button", { name: "User menu", exact: true })).toBeVisible();
        expect(await accountExists(request, homeserver, admin, username)).toBe(true);

        const { body } = await adminApi<RegistrationToken>(
            request,
            homeserver,
            admin,
            "GET",
            `/v1/registration_tokens/${invite}`,
        );
        expect(body.completed).toBe(1);
    });

    test("without an invite code nobody can sign up", async ({ page, homeserver, request }) => {
        const admin = await adminToken(homeserver);
        const username = newUsername("nocode");

        await fillSignUpForm(page, username);
        // The step offers no way past it with an empty code.
        await expect(page.getByRole("button", { name: "Continue", exact: true })).toBeDisabled();

        // Nor can a client skip the step: Synapse insists on the token stage in every flow it offers.
        const res = await request.post(`${homeserver.baseUrl}/_matrix/client/v3/register`, {
            data: { username, password: PASSWORD },
        });
        expect(res.status()).toBe(401);
        const { flows, session } = await res.json();
        for (const flow of flows as { stages: string[] }[]) {
            expect(flow.stages).toContain("m.login.registration_token");
        }
        const dummy = await request.post(`${homeserver.baseUrl}/_matrix/client/v3/register`, {
            data: { username, password: PASSWORD, auth: { type: "m.login.dummy", session } },
        });
        expect(dummy.status()).toBe(401);

        expect(await accountExists(request, homeserver, admin, username)).toBe(false);
    });

    test("a wrong invite code is refused", async ({ page, homeserver, request }) => {
        const admin = await adminToken(homeserver);
        const username = newUsername("wrong");

        await fillSignUpForm(page, username);
        await submitInvite(page, "not-a-real-code");

        await expectRejected(page);
        expect(await accountExists(request, homeserver, admin, username)).toBe(false);
    });

    test("a one-use invite code cannot sign up a second friend", async ({ page, homeserver, request }) => {
        const admin = await adminToken(homeserver);
        const invite = await createInvite(request, homeserver, admin, 1);
        await registerWithInvite(request, homeserver, newUsername("first"), invite);
        const second = newUsername("second");

        await fillSignUpForm(page, second);
        await submitInvite(page, invite);

        await expectRejected(page);
        expect(await accountExists(request, homeserver, admin, second)).toBe(false);
    });

    test("a deleted invite code is refused", async ({ page, homeserver, request }) => {
        const admin = await adminToken(homeserver);
        const invite = await createInvite(request, homeserver, admin, null);
        const { status } = await adminApi(request, homeserver, admin, "DELETE", `/v1/registration_tokens/${invite}`);
        expect(status).toBe(200);
        const username = newUsername("revoked");

        await fillSignUpForm(page, username);
        await submitInvite(page, invite);

        await expectRejected(page);
        expect(await accountExists(request, homeserver, admin, username)).toBe(false);
    });
});

test.describe("Invite-code sign-up in Chinese", () => {
    // Serve sign-up as BabaCom ships it: its feature flags and its Chinese wording.
    test.use({
        config: {
            custom_translations_url: babacomConfig.custom_translations_url,
            setting_defaults: { ...babacomConfig.setting_defaults, language: "zh-hans" },
        },
    });

    test("calls the token an invite code and explains a wrong one", async ({ page, homeserver, request }) => {
        const admin = await adminToken(homeserver);
        const username = newUsername("zh");

        // UIFeature.registration in config.babacom.json is what puts this link on the login page.
        await page.goto("/#/login");
        await expect(page.locator(".mx_AuthBody_changeFlow")).toHaveText("有邀请码？注册账户");
        await page.getByRole("button", { name: "注册账户" }).click();

        await page.getByRole("textbox", { name: "用户名", exact: true }).fill(username);
        await page.getByPlaceholder("密码", { exact: true }).fill(PASSWORD);
        await page.getByPlaceholder("确认密码", { exact: true }).fill(PASSWORD);
        await page.getByRole("button", { name: "注册", exact: true }).click();

        await expect(page.getByText("请输入管理员给你的邀请码。")).toBeVisible();
        await page.getByRole("textbox", { name: "邀请码" }).fill("not-a-real-code");
        await page.getByRole("button", { name: "继续", exact: true }).click();

        await expect(page.getByRole("alert")).toHaveText(
            "邀请码无效：可能输错了、已用完或已被撤销。请向管理员要一个新的邀请码。",
        );
        expect(await accountExists(request, homeserver, admin, username)).toBe(false);
    });
});
