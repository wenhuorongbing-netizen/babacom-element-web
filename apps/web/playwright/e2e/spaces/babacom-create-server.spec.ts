/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { populateLocalStorageWithCredentials, routeConfigJson } from "@element-hq/element-web-playwright-common";

import babacomConfig from "../../../config.babacom.json" with { type: "json" };
import { test, expect } from "../../element-web-test";

const INVITE_PREFIX = "https://app.beidi.games/#/room/";

/**
 * Anyone can create a BabaCom server, as on Discord: it starts with a text and a voice channel, and a friend who opens
 * its invite link joins the server and lands in both channels without joining each one.
 */
test.use({
    displayName: "Alice",
    config: {
        babacom: { servers: true },
        permalink_prefix: babacomConfig.permalink_prefix,
    },
});

test.describe("BabaCom servers", () => {
    test("a member creates a server and a friend joins it through the invite link", async ({
        page,
        app,
        user,
        homeserver,
        browser,
        config,
    }) => {
        test.setTimeout(120_000);

        // Alice creates a server from the "+" in the server bar
        await page.getByRole("button", { name: "Create a server" }).click();
        const dialog = page.getByRole("dialog", { name: "Create a server" });
        const name = dialog.getByRole("textbox", { name: "Server name" });
        // The suggestion uses her name, or her username until her profile has loaded, never the full account ID
        await expect(name).toHaveValue(/^(Alice|user_[^:']+)'s server$/);
        await expect(dialog).toContainText("It starts with a text channel and a voice channel.");
        await name.fill("Game night");
        await dialog.getByRole("button", { name: "Create" }).click();
        await expect(dialog).toHaveCount(0);

        // She lands in the new server's text channel, with the voice channel next to it
        const serverButton = page.getByRole("button", { name: "Game night", exact: true });
        await expect(serverButton).toHaveClass(/mx_SpaceButton_active/);
        await expect(page.locator("header").getByRole("heading", { level: 1, name: "general" })).toBeVisible();
        // The server's own channel sidebar replaces the room list: categories, with the open channel marked
        const aliceChannels = page.getByRole("navigation", { name: "Game night channels" });
        await expect(aliceChannels.getByRole("region", { name: "Text channels" })).toBeVisible();
        await expect(aliceChannels.getByRole("button", { name: "general", exact: true })).toHaveAttribute(
            "aria-current",
            "page",
        );
        await expect(
            aliceChannels
                .getByRole("region", { name: "Voice channels" })
                .getByRole("button", { name: "Voice", exact: true }),
        ).toBeVisible();

        // The invite link points at BabaCom, not at matrix.to
        await serverButton.click({ button: "right" });
        await page.locator(".mx_SpacePanel_contextMenu").getByRole("menuitem", { name: "Invite" }).click();
        await page.locator(".mx_SpacePublicShare").getByRole("button", { name: "Share invite link" }).click();
        const link = await app.getClipboard();
        expect(link.startsWith(INVITE_PREFIX)).toBe(true);
        const spaceId = decodeURIComponent(link.slice(INVITE_PREFIX.length).split("?")[0]);
        await page.keyboard.press("Escape");

        // It is a server, not a plain space
        const marker = await homeserver.csApi.request(
            "GET",
            `/v3/rooms/${encodeURIComponent(spaceId)}/state/com.babacom.server/`,
            user.accessToken,
        );
        expect(marker).toEqual({ version: 1 });

        // Bob opens the link in his own browser and joins
        const bob = await homeserver.registerUser("bob-create-server", "password", "Bob");
        const bobContext = await browser.newContext({ baseURL: new URL(page.url()).origin });
        const bobPage = await bobContext.newPage();
        await routeConfigJson(bobContext, homeserver.baseUrl, config);
        await populateLocalStorageWithCredentials(bobPage, bob);
        await bobPage.goto(`/${link.slice(link.indexOf("#"))}`);
        await bobPage.getByRole("button", { name: "Join", exact: true }).click();

        // Joining the server put him in both channels
        await expect
            .poll(
                async () =>
                    (
                        (await homeserver.csApi.request("GET", "/v3/joined_rooms", bob.accessToken)) as {
                            joined_rooms: string[];
                        }
                    ).joined_rooms.length,
                { timeout: 30_000 },
            )
            .toBe(3);
        const bobChannels = bobPage.getByRole("navigation", { name: "Game night channels" });
        await expect(bobChannels.getByRole("button", { name: "general", exact: true })).toBeVisible();
        await expect(bobChannels.getByRole("button", { name: "Voice", exact: true })).toBeVisible();
        // Bob may not manage channels, so the category "+" is not offered to him
        await expect(bobChannels.getByRole("button", { name: "Create channel in Text channels" })).toHaveCount(0);

        await bobContext.close();
    });
});
