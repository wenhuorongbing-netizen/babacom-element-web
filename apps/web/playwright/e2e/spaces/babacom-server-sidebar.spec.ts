/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { type Page } from "@playwright/test";

import { test, expect } from "../../element-web-test";

/**
 * A BabaCom server shows a Discord-style channel sidebar: a server menu, collapsible categories with their own "+",
 * and the person's own panel at the bottom.
 */
test.use({
    displayName: "Alice",
    config: { babacom: { servers: true } },
});

async function createServer(page: Page, name: string): Promise<void> {
    await page.getByRole("button", { name: "Create a server" }).click();
    const dialog = page.getByRole("dialog", { name: "Create a server" });
    await dialog.getByRole("textbox", { name: "Server name" }).fill(name);
    await dialog.getByRole("button", { name: "Create" }).click();
    await expect(dialog).toHaveCount(0);
}

test.describe("BabaCom server sidebar", () => {
    test("the owner adds a category and a channel, and collapsed categories stay collapsed", async ({ page, user }) => {
        test.setTimeout(120_000);
        await createServer(page, "Game night");
        const sidebar = page.getByRole("navigation", { name: "Game night channels" });
        await expect(sidebar.getByRole("button", { name: "general", exact: true })).toHaveAttribute(
            "aria-current",
            "page",
        );

        // The person's own panel shows their name and Matrix ID
        await expect(sidebar).toContainText("Alice");
        await expect(sidebar).toContainText(user.userId);
        await expect(sidebar.getByRole("button", { name: "User settings" })).toBeVisible();

        // A new category from the server menu
        await sidebar.getByRole("button", { name: "Game night server menu" }).click();
        await page.getByRole("menuitem", { name: "Create category" }).click();
        const categoryDialog = page.getByRole("dialog", { name: "Create category" });
        await categoryDialog.getByRole("textbox", { name: "Category name" }).fill("Events");
        await categoryDialog.getByRole("button", { name: "Create category" }).click();
        await expect(categoryDialog).toHaveCount(0);
        const events = sidebar.getByRole("region", { name: "Events" });
        await expect(events).toBeVisible();

        // A new text channel from that category's "+": the name follows Discord's style and it opens at once
        await sidebar.getByRole("button", { name: "Create channel in Events" }).click();
        const channelDialog = page.getByRole("dialog", { name: "Create channel" });
        await channelDialog.getByRole("textbox", { name: "Channel name" }).fill("Movie Night");
        await channelDialog.getByRole("button", { name: "Create channel" }).click();
        await expect(channelDialog).toHaveCount(0);
        await expect(events.getByRole("button", { name: "movie-night", exact: true })).toHaveAttribute(
            "aria-current",
            "page",
        );

        // Collapsing a category hides its channels, except the open one
        const textChannels = sidebar.getByRole("region", { name: "Text channels" });
        await textChannels.getByRole("button", { name: "Text channels", exact: true }).click();
        await expect(textChannels.getByRole("button", { name: "general", exact: true })).toHaveCount(0);
        await events.getByRole("button", { name: "Events", exact: true }).click();
        await expect(events.getByRole("button", { name: "movie-night", exact: true })).toBeVisible();

        // After a reload the new category, its channel and the collapsed state are all still there
        await page.reload();
        await expect(
            sidebar.getByRole("region", { name: "Events" }).getByRole("button", { name: "movie-night", exact: true }),
        ).toBeVisible();
        await expect(
            sidebar
                .getByRole("region", { name: "Text channels" })
                .getByRole("button", { name: "Text channels", exact: true }),
        ).toHaveAttribute("aria-expanded", "false");
        await expect(sidebar.getByRole("button", { name: "general", exact: true })).toHaveCount(0);
    });

    test("the server menu offers the invite and the settings", async ({ page, user: _user }) => {
        await createServer(page, "Study group");
        const sidebar = page.getByRole("navigation", { name: "Study group channels" });
        await sidebar.getByRole("button", { name: "Study group server menu" }).click();
        for (const item of ["Invite friends", "Server settings", "Create channel", "Create category", "Leave server"]) {
            await expect(page.getByRole("menuitem", { name: item })).toBeVisible();
        }
        await page.getByRole("menuitem", { name: "Invite friends" }).click();
        await expect(page.locator(".mx_SpacePublicShare")).toBeVisible();
    });
});
