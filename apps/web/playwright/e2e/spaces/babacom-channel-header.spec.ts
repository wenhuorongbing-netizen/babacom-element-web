/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { test, expect } from "../../element-web-test";

/**
 * A channel of a BabaCom server has a Discord-style header ("# name | topic" and buttons for threads, pins, members
 * and search), and its member list is open beside the messages, split into online and offline people.
 */
test.use({
    displayName: "Alice",
    config: { babacom: { servers: true } },
});

test.describe("BabaCom channel header", () => {
    test("the member list is open by default and remembers being closed", async ({ page, user }) => {
        test.setTimeout(120_000);
        await page.getByRole("button", { name: "Create a server" }).click();
        const dialog = page.getByRole("dialog", { name: "Create a server" });
        await dialog.getByRole("textbox", { name: "Server name" }).fill("Game night");
        await dialog.getByRole("button", { name: "Create" }).click();
        await expect(dialog).toHaveCount(0);

        // The channel header names the channel and offers the Discord buttons
        const header = page.locator("header").filter({ has: page.getByRole("heading", { level: 1, name: "general" }) });
        await expect(header.getByText("#", { exact: true })).toBeVisible();
        for (const name of ["Threads", "Pinned messages", "Search general"]) {
            await expect(header.getByRole("button", { name })).toBeVisible();
        }
        const members = header.getByRole("button", { name: "Member list" });

        // The member list is already open, with Alice under the online heading and her Matrix ID shown
        await expect(members).toHaveAttribute("aria-pressed", "true");
        const memberList = page.getByRole("listbox", { name: "Member list" });
        await expect(page.getByText("Online — 1")).toBeVisible({ timeout: 20_000 });
        await expect(memberList).toContainText(user.userId);

        // Closing it is remembered, also after a reload
        await members.click();
        await expect(members).toHaveAttribute("aria-pressed", "false");
        await expect(memberList).toHaveCount(0);
        await page.reload();
        await expect(page.getByRole("button", { name: "Member list" })).toHaveAttribute("aria-pressed", "false");
        await expect(page.getByRole("listbox", { name: "Member list" })).toHaveCount(0);

        // Threads open from the header like on Discord, and the button shows it
        await page.getByRole("button", { name: "Threads" }).click();
        await expect(page.getByRole("button", { name: "Threads" })).toHaveAttribute("aria-pressed", "true");
    });
});
