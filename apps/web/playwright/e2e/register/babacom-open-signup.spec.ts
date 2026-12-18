/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import { type APIRequestContext, type Page } from "@playwright/test";

import babacomConfig from "../../../config.babacom.json" with { type: "json" };
import { test, expect } from "../../element-web-test";
import { type HomeserverInstance } from "../../plugins/homeserver";

const SERVER_NAME = "localhost";
const ADMIN_LOCALPART = "babaadmin";
const ADMIN_PASSWORD = "baba admin password";
const SPACE_ALIAS = "babacom";
const CHANNELS = [
    { alias: "lobby", name: "Lobby" },
    { alias: "voice", name: "Voice" },
];

/**
 * Anyone can sign up from the web page: no invite code, no email. Synapse runs here as on matrix.beidi.games, with
 * open registration and `auto_join_rooms` for the BabaCom space and its default channels.
 */
test.use({
    _homeserver: [
        async ({ _homeserver: container }, use) => {
            container.withConfig({
                enable_registration: true,
                enable_registration_without_verification: true,
                registration_requires_token: false,
                auto_join_rooms: [
                    `#${SPACE_ALIAS}:${SERVER_NAME}`,
                    ...CHANNELS.map(({ alias }) => `#${alias}:${SERVER_NAME}`),
                ],
                // The admin creates the space and channels below, with names, rather than Synapse creating bare rooms.
                autocreate_auto_join_rooms: false,
                auto_join_mxid_localpart: ADMIN_LOCALPART,
            });
            await use(container);
        },
        { scope: "worker" },
    ],
    context: async ({ homeserverType, context }, use, testInfo) => {
        testInfo.skip(homeserverType !== "synapse", "auto-join is configured through Synapse's homeserver.yaml");
        await use(context);
    },
});

const PASSWORD = "totally a great password";

/** A username nobody on the shared worker homeserver has used yet. */
function newUsername(prefix: string): string {
    return `${prefix}${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

/** Calls the client-server API as the admin; a room that already exists (alias in use) is not an error. */
async function clientApi(
    request: APIRequestContext,
    homeserver: HomeserverInstance,
    token: string,
    method: "POST" | "PUT",
    path: string,
    data: object,
): Promise<{ status: number; body: Record<string, any> }> {
    const res = await request.fetch(`${homeserver.baseUrl}/_matrix/client/v3${path}`, {
        method,
        headers: { Authorization: `Bearer ${token}` },
        data,
    });
    return { status: res.status(), body: await res.json() };
}

/**
 * Creates the community as the admin, the way it exists on the real server: a public space "BabaCom" with the public
 * channels Lobby and Voice as its children. Safe to run again on the same worker homeserver.
 */
async function createCommunity(request: APIRequestContext, homeserver: HomeserverInstance): Promise<void> {
    // The Synapse test container has exec; the shared HomeserverInstance type does not declare it.
    const result = await (homeserver as HomeserverInstance & { exec(cmd: string[]): Promise<{ output: string }> }).exec(
        [
            "register_new_matrix_user",
            "-c",
            "/data/homeserver.yaml",
            "-u",
            ADMIN_LOCALPART,
            "-p",
            ADMIN_PASSWORD,
            "--admin",
            "http://localhost:8008",
        ],
    );
    // A later test in the same worker finds the admin already there.
    if (!/Success|already taken/i.test(result.output)) throw new Error(`Could not create admin: ${result.output}`);
    const { accessToken } = await homeserver.loginUser(ADMIN_LOCALPART, ADMIN_PASSWORD);

    const create = async (name: string, alias: string, space: boolean): Promise<string | undefined> => {
        const { status, body } = await clientApi(request, homeserver, accessToken, "POST", "/createRoom", {
            name,
            room_alias_name: alias,
            visibility: "public",
            preset: "public_chat",
            ...(space ? { creation_content: { type: "m.space" } } : {}),
        });
        if (status === 400 && body.errcode === "M_ROOM_IN_USE") return undefined;
        expect(status).toBe(200);
        return body.room_id as string;
    };

    const spaceId = await create("BabaCom", SPACE_ALIAS, true);
    if (!spaceId) return;
    for (const { alias, name } of CHANNELS) {
        const channelId = await create(name, alias, false);
        const { status } = await clientApi(
            request,
            homeserver,
            accessToken,
            "PUT",
            `/rooms/${encodeURIComponent(spaceId)}/state/m.space.child/${encodeURIComponent(channelId!)}`,
            { via: [SERVER_NAME] },
        );
        expect(status).toBe(200);
    }
}

/** Fills Element's sign-up form and submits it. There is no invite step to go through. */
async function signUp(page: Page, username: string): Promise<void> {
    await page.goto("/#/register");
    await page.getByRole("textbox", { name: "Username", exact: true }).fill(username);
    await page.getByPlaceholder("Password", { exact: true }).fill(PASSWORD);
    await page.getByPlaceholder("Confirm password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Register", exact: true }).click();
}

test.describe("Open sign-up", () => {
    test("a new member signs up without an invite code and lands in the BabaCom space", async ({
        page,
        app,
        homeserver,
        request,
    }) => {
        await createCommunity(request, homeserver);

        await signUp(page, newUsername("friend"));

        await expect(page).toHaveURL(/\/#\/home$/);
        await expect(page.getByRole("textbox", { name: "Registration token" })).toHaveCount(0);
        await expect(page.getByRole("button", { name: "User menu", exact: true })).toBeVisible();

        // The space is in the space bar, and both default channels are already joined.
        // The server joins the new member in the background, so give the space time to appear.
        await expect(page.getByRole("button", { name: "BabaCom", exact: true })).toBeVisible({ timeout: 30_000 });
        await app.viewSpaceByName("BabaCom");
        const roomList = page.getByTestId("room-list");
        for (const { name } of CHANNELS) {
            await expect(roomList.locator(`[title="${name}"]`).first()).toBeVisible();
        }
    });

    test("the server offers sign-up without a registration token", async ({ homeserver, request }) => {
        const res = await request.post(`${homeserver.baseUrl}/_matrix/client/v3/register`, {
            data: { username: newUsername("probe"), password: PASSWORD },
        });
        expect(res.status()).toBe(401);
        const { flows } = await res.json();
        expect(flows.length).toBeGreaterThan(0);
        for (const flow of flows as { stages: string[] }[]) {
            expect(flow.stages).not.toContain("m.login.registration_token");
        }
    });
});

test.describe("Open sign-up in Chinese", () => {
    // Serve sign-up as BabaCom ships it: its feature flags and its Chinese wording.
    test.use({
        config: {
            custom_translations_url: babacomConfig.custom_translations_url,
            setting_defaults: { ...babacomConfig.setting_defaults, language: "zh-hans" },
        },
    });

    test("invites people to sign up without mentioning an invite code", async ({ page }) => {
        // UIFeature.registration in config.babacom.json is what puts this link on the login page.
        await page.goto("/#/login");
        await expect(page.locator(".mx_AuthBody_changeFlow")).toHaveText("第一次来？注册账号");
    });
});
