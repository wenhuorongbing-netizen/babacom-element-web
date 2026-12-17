/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import { type APIRequestContext, type Locator, type Page } from "@playwright/test";

import { test, expect } from "../../element-web-test";
import { type HomeserverInstance } from "../../plugins/homeserver";
import { type ElementAppPage } from "../../pages/ElementAppPage";

/**
 * BabaCom's admin page in user settings: invite codes and member accounts, through the Synapse admin API. On the real
 * server the API is reached through an SSH tunnel; here the client's `babacom.admin_api_base_url` points straight at
 * the test homeserver, which is just as cross-site for the browser.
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
        testInfo.skip(homeserverType !== "synapse", "the admin page talks to the Synapse admin API");
        await use(context);
    },
    config: async ({ homeserver }, use) => use({ babacom: { admin_api_base_url: homeserver.baseUrl } }),
});

const ADMIN_PASSWORD = "admin page password";
const FRIEND_PASSWORD = "friend's own password";

/** A username nobody on the shared worker homeserver has used yet. */
function newUsername(prefix: string): string {
    return `${prefix}${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

/** Signs up through the client-server API with an invite code, completing every stage Synapse asks for. */
async function signUp(
    request: APIRequestContext,
    homeserver: HomeserverInstance,
    username: string,
    code: string,
): Promise<number> {
    const url = `${homeserver.baseUrl}/_matrix/client/v3/register`;
    const first = await request.post(url, { data: { username, password: FRIEND_PASSWORD } });
    if (first.status() !== 401) return first.status();
    const { session } = (await first.json()) as { session: string };
    const withCode = await request.post(url, {
        data: {
            username,
            password: FRIEND_PASSWORD,
            auth: { type: "m.login.registration_token", token: code, session },
        },
    });
    if (withCode.status() !== 401) return withCode.status();
    const done = await request.post(url, {
        data: { username, password: FRIEND_PASSWORD, auth: { type: "m.login.dummy", session } },
    });
    return done.status();
}

/** Whether a password signs in to an account. */
async function canSignIn(
    request: APIRequestContext,
    homeserver: HomeserverInstance,
    username: string,
    password: string,
): Promise<boolean> {
    const res = await request.post(`${homeserver.baseUrl}/_matrix/client/v3/login`, {
        data: { type: "m.login.password", identifier: { type: "m.id.user", user: username }, password },
    });
    return res.ok();
}

/** Opens user settings once the admin check has answered, so a missing tab means the page is hidden. */
async function openSettingsAfterAdminCheck(page: Page, app: ElementAppPage): Promise<Locator> {
    const adminCheck = page.waitForResponse((res) => /\/_synapse\/admin\/v1\/users\/[^/]+\/admin$/.test(res.url()));
    const dialog = await app.settings.openUserSettings();
    await adminCheck;
    return dialog;
}

test.describe("as a server admin", () => {
    test.use({
        credentials: async ({ homeserver }, use) => {
            // Jack's account on the real server is a server admin made with Synapse's own tool; do the same here.
            const username = newUsername("pageadmin");
            const result = await (
                homeserver as HomeserverInstance & { exec(cmd: string[]): Promise<{ output: string }> }
            ).exec([
                "register_new_matrix_user",
                "-c",
                "/data/homeserver.yaml",
                "-u",
                username,
                "-p",
                ADMIN_PASSWORD,
                "--admin",
                "http://localhost:8008",
            ]);
            if (!/Success/i.test(result.output)) throw new Error(`Could not create admin: ${result.output}`);
            await use({ ...(await homeserver.loginUser(username, ADMIN_PASSWORD)), displayName: username });
        },
    });

    test("manages invite codes and friends' accounts", async ({ page, app, user, homeserver, request }) => {
        test.slow();
        const dialog = await openSettingsAfterAdminCheck(page, app);
        await dialog.getByRole("tab", { name: "Admin" }).click();
        await expect(dialog.getByRole("heading", { name: "Invite codes" })).toBeVisible();

        // The admin's own row shows the Matrix ID and offers no actions.
        const self = dialog.getByRole("listitem", { name: user.userId });
        await expect(self).toContainText(user.userId);
        await expect(self.getByRole("button")).toHaveCount(0);

        // Create a one-use code; it is listed first.
        await dialog.getByLabel("Uses").fill("1");
        await dialog.getByRole("button", { name: "Create invite code" }).click();
        await expect(dialog.getByRole("status")).toHaveText("Invite code created.");
        const codeRow = dialog.getByRole("list", { name: "Invite codes" }).getByRole("listitem").first();
        const code = (await codeRow.getAttribute("aria-label"))!;
        await expect(codeRow).toContainText("Usable · 0 of 1 used");

        // A friend signs up with it, and the page shows the friend after a refresh.
        const friend = newUsername("friend");
        expect(await signUp(request, homeserver, friend, code)).toBe(200);
        const friendId = `@${friend}:${user.userId.split(":").slice(1).join(":")}`;

        // A second code, revoked before anyone uses it, no longer signs anyone up.
        await dialog.getByRole("button", { name: "Create invite code" }).click();
        await expect(dialog.getByRole("status")).toHaveText("Invite code created.");
        const revokedRow = dialog.getByRole("list", { name: "Invite codes" }).getByRole("listitem").first();
        const revoked = (await revokedRow.getAttribute("aria-label"))!;
        expect(revoked).not.toBe(code);
        await revokedRow.getByRole("button", { name: "Revoke" }).click();
        await expect(dialog.getByRole("status")).toHaveText("Invite code revoked.");
        await expect(dialog.getByRole("listitem", { name: revoked })).toHaveCount(0);
        expect(await signUp(request, homeserver, newUsername("late"), revoked)).not.toBe(200);

        // Reopen the tab to load the new account.
        await dialog.getByRole("tab", { name: "Help & About" }).click();
        await dialog.getByRole("tab", { name: "Admin" }).click();
        const friendRow = dialog.getByRole("listitem", { name: friendId });
        await expect(friendRow).toContainText(friendId);

        // Reset the friend's password: the temporary one works and the old one stops working.
        await friendRow.getByRole("button", { name: "Reset password" }).click();
        const temporary = (await dialog.getByLabel("Temporary password").textContent())!.trim();
        expect(temporary).toHaveLength(16);
        expect(await canSignIn(request, homeserver, friend, FRIEND_PASSWORD)).toBe(false);
        expect(await canSignIn(request, homeserver, friend, temporary)).toBe(true);
        await dialog.getByRole("button", { name: "Close", exact: true }).click();
        await expect(dialog.getByLabel("Temporary password")).toHaveCount(0);

        // Deactivate the friend after confirming: nobody can sign in to the account any more.
        await friendRow.getByRole("button", { name: "Deactivate" }).click();
        await dialog.getByRole("button", { name: "Deactivate account" }).click();
        await expect(dialog.getByRole("status")).toHaveText("Account deactivated.");
        await expect(friendRow).toContainText("Deactivated");
        expect(await canSignIn(request, homeserver, friend, temporary)).toBe(false);
    });
});

test("is hidden from a member who is not a server admin", async ({ page, app, user }) => {
    const dialog = await openSettingsAfterAdminCheck(page, app);
    await expect(dialog.getByRole("tab", { name: "Help & About" })).toBeVisible();
    await expect(dialog.getByRole("tab", { name: "Admin" })).toHaveCount(0);
});
