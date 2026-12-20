/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { type Page } from "@playwright/test";
import { populateLocalStorageWithCredentials, routeConfigJson } from "@element-hq/element-web-playwright-common";

import { test, expect } from "../../element-web-test";

/**
 * Discord-style roles in a BabaCom server: the owner creates a role, gives it a permission and gives it to a member,
 * who then has that permission in the app and in Matrix itself, and loses it with the role. Nobody can edit a role
 * ranked at or above their own.
 */
test.use({
    displayName: "Alice",
    config: { babacom: { servers: true } },
});

const SERVER = "Guild";

/** Open a tab of the server's settings from the server menu. */
async function openSettings(page: Page, tab: "Roles" | "Members") {
    await page.getByRole("button", { name: `${SERVER} server menu` }).click();
    await page.getByRole("menuitem", { name: "Server settings" }).click();
    const dialog = page.getByRole("dialog", { name: `${SERVER} settings` });
    await dialog.getByRole("tab", { name: tab }).click();
    return dialog;
}

test.describe("BabaCom server roles", () => {
    test("a role gives a member a permission until it is taken away, and higher roles stay out of reach", async ({
        page,
        user: _user,
        app,
        homeserver,
        browser,
        config,
    }) => {
        test.setTimeout(240_000);

        await page.getByRole("button", { name: "Create a server" }).click();
        const createDialog = page.getByRole("dialog", { name: "Create a server" });
        await createDialog.getByRole("textbox", { name: "Server name" }).fill(SERVER);
        await createDialog.getByRole("button", { name: "Create" }).click();
        await expect(createDialog).toHaveCount(0);
        const spaceId = await app.client.evaluate(
            (client, name) => client.getRooms().find((room) => room.isSpaceRoom() && room.name === name)!.roomId,
            SERVER,
        );

        // Bob joins the server and opens it
        const bob = await homeserver.registerUser("bob-server-roles", "password", "Bob");
        await homeserver.csApi.request("POST", `/v3/join/${encodeURIComponent(spaceId)}`, bob.accessToken, {});
        const bobContext = await browser.newContext({ baseURL: new URL(page.url()).origin });
        const bobPage = await bobContext.newPage();
        await routeConfigJson(bobContext, homeserver.baseUrl, config);
        await populateLocalStorageWithCredentials(bobPage, bob);
        await bobPage.goto("/");
        await bobPage.getByRole("button", { name: SERVER, exact: true }).click();
        const bobChannels = bobPage.getByRole("navigation", { name: `${SERVER} channels` });
        await expect(bobChannels.getByRole("button", { name: "general", exact: true })).toBeVisible();
        const bobCreateChannel = bobChannels.getByRole("button", { name: "Create channel in Text channels" });
        await expect(bobCreateChannel).toHaveCount(0);

        /** Whether Matrix lets Bob add a channel to the server. */
        const bobMayAddChannel = () =>
            homeserver.csApi
                .request(
                    "PUT",
                    `/v3/rooms/${encodeURIComponent(spaceId)}/state/m.space.child/${encodeURIComponent("!probe:localhost")}`,
                    bob.accessToken,
                    {},
                )
                .then(
                    () => true,
                    () => false,
                );

        // Alice creates 管理 (Mods) with 管理频道 and gives it to Bob
        const dialog = await openSettings(page, "Roles");
        await dialog.getByRole("button", { name: "Create role" }).click();
        const roleName = dialog.getByRole("textbox", { name: "Role name" });
        await expect(roleName).toHaveValue("new role");
        await roleName.fill("Mods");
        await roleName.press("Enter");
        await expect(dialog.getByRole("button", { name: /^Mods/ })).toBeVisible();
        await dialog.getByRole("switch", { name: "Manage channels" }).click();
        await expect(dialog.getByRole("switch", { name: "Manage channels" })).toBeChecked();
        // Taking over a screen share is a permission of its own
        await dialog.getByRole("switch", { name: "Take over screen share" }).click();
        await expect(dialog.getByRole("switch", { name: "Take over screen share" })).toBeChecked();

        await dialog.getByRole("tab", { name: "Members" }).click();
        await expect(dialog.getByText(bob.userId)).toBeVisible();
        await dialog.getByRole("button", { name: "Give Bob a role" }).click();
        await page.getByRole("menuitem", { name: "Mods" }).click();
        await expect(dialog.getByRole("list", { name: "Roles of Bob" })).toContainText("Mods");

        // Bob can now create a channel, in the app and in Matrix
        await expect(bobCreateChannel).toBeVisible();
        await bobCreateChannel.click();
        const channelDialog = bobPage.getByRole("dialog", { name: "Create channel" });
        await channelDialog.getByRole("textbox", { name: "Channel name" }).fill("bob-room");
        await channelDialog.getByRole("button", { name: "Create channel" }).click();
        await expect(channelDialog).toHaveCount(0);
        await expect(bobChannels.getByRole("button", { name: "bob-room", exact: true })).toBeVisible();
        // Alice's settings dialog hides her sidebar from the accessibility tree, so check her client joined it
        await expect
            .poll(() =>
                app.client.evaluate((client) =>
                    client.getRooms().some((room) => room.name === "bob-room" && room.getMyMembership() === "join"),
                ),
            )
            .toBe(true);

        // Taking the role away takes the permission with it
        await dialog.getByRole("button", { name: "Remove Mods from Bob" }).click();
        await expect(dialog.getByRole("list", { name: "Roles of Bob" })).not.toContainText("Mods");
        await expect(bobCreateChannel).toHaveCount(0);
        expect(await bobMayAddChannel()).toBe(false);

        // Mods may now manage roles, and a new Admins role goes above it
        await dialog.getByRole("tab", { name: "Roles" }).click();
        await dialog.getByRole("button", { name: /^Mods/ }).click();
        await dialog.getByRole("switch", { name: "Manage roles" }).click();
        await expect(dialog.getByRole("switch", { name: "Manage roles" })).toBeChecked();
        await dialog.getByRole("button", { name: "Create role" }).click();
        await roleName.fill("Admins");
        await roleName.press("Enter");
        await dialog.getByRole("button", { name: "Move up" }).click();
        await expect(dialog.getByRole("navigation", { name: "Roles" }).getByRole("listitem")).toHaveText([
            /^Admins/,
            /^Mods/,
            /^@everyone/,
        ]);
        await dialog.getByRole("tab", { name: "Members" }).click();
        await dialog.getByRole("button", { name: "Give Bob a role" }).click();
        await page.getByRole("menuitem", { name: "Mods" }).click();
        await expect(dialog.getByRole("list", { name: "Roles of Bob" })).toContainText("Mods");

        // Bob manages roles below his own, but Admins and his own Mods are locked for him
        const bobDialog = await openSettings(bobPage, "Roles");
        await bobDialog.getByRole("button", { name: /^Admins/ }).click();
        await expect(bobDialog.getByText("You can only edit roles below your own highest role.")).toBeVisible();
        await expect(bobDialog.getByRole("textbox", { name: "Role name" })).toHaveAttribute("readonly");
        await expect(bobDialog.getByRole("button", { name: "Delete role" })).toBeDisabled();
        await bobDialog.getByRole("button", { name: /^Mods/ }).click();
        await expect(bobDialog.getByText("You can only edit roles below your own highest role.")).toBeVisible();
        await expect(bobDialog.getByRole("button", { name: "Create role" })).toBeEnabled();

        // Matrix refuses Bob raising himself to Admins' level behind the app's back
        const levelsPath = `/v3/rooms/${encodeURIComponent(spaceId)}/state/m.room.power_levels/`;
        const levels = await homeserver.csApi.request<{ users: Record<string, number> }>(
            "GET",
            levelsPath,
            bob.accessToken,
        );
        expect(levels.users[bob.userId]).toBe(98);
        await expect(
            homeserver.csApi.request("PUT", levelsPath, bob.accessToken, {
                ...levels,
                users: { ...levels.users, [bob.userId]: 99 },
            }),
        ).rejects.toThrow(/403/);

        await bobContext.close();
    });
});
