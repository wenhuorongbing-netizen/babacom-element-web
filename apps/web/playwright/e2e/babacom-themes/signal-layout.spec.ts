/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import { type Locator, type Page } from "@playwright/test";

import babacomConfig from "../../../config.babacom.json" with { type: "json" };
import { expect, test } from "../../element-web-test";
import { Bot } from "../../pages/bot";
import { openTextChannel, settle, type TextChannel } from "./text-channel";

/**
 * Signal's layout (docs/babacom-themes/signal.md): column widths, the header, the day label, the composer, the
 * member panel and motion, each as the computed style the spec promises. Colours and fonts are covered by
 * babacom-themes.spec.ts. Messages use Element's Modern layout, which Signal leaves alone.
 */
test.use({
    displayName: "Jack",
    config: {
        default_theme: "custom-Signal",
        setting_defaults: { ...babacomConfig.setting_defaults, language: "en" },
    },
});

// Compound token values of the Signal theme, as the browser reports them.
const META_TEXT = "rgb(138, 148, 156)";
const SELECTED_ROW = "rgb(24, 28, 32)";
const HAIRLINE = "rgb(30, 36, 40)";
const SIGNAL = "rgb(198, 242, 78)";

let channel: TextChannel;

test.beforeEach(async ({ page, app, homeserver, user: _user }) => {
    channel = await openTextChannel(page, app, homeserver);
});

/** The tile holding a message, which is a list item in the timeline. */
function tileOf(page: Page, text: string): Locator {
    return page.getByRole("listitem").filter({ hasText: text });
}

/** The room header bar. Only its class identifies it: the bar is a `header` that has no landmark role here. */
function roomHeader(page: Page): Locator {
    return page.locator("header.mx_RoomHeader");
}

/** The composer's bordered field. Only its class identifies it: the textbox sits inside the field with its buttons. */
function composerField(page: Page): Locator {
    return page.locator(".mx_MessageComposer_row");
}

async function openMemberList(page: Page): Promise<void> {
    await page.getByRole("button", { name: "Room info" }).first().click();
    // The member list is the right panel's "People" page.
    await page.getByRole("menuitem", { name: "People" }).click();
}

test.describe("Signal layout", () => {
    test("is the chosen theme", async ({ page }) => {
        await expect(page.locator("body")).toHaveAttribute("data-babacom-theme", "signal");
    });

    test("holds the room list at 208px with 32px square rows and no avatars", async ({ page }) => {
        // The panel is a column with no role of its own.
        await expect(page.locator(".mx_RoomListPanel")).toHaveJSProperty("offsetWidth", 208);

        const row = page.getByRole("option", { name: "大厅" });
        await expect(row.locator(".mx_BaseAvatar")).toBeHidden();
        // The row's filled box is the item's only child.
        const filled = row.locator("> div");
        await expect(filled).toHaveJSProperty("offsetHeight", 32);
        await expect(filled).toHaveCSS("border-top-left-radius", "2px");
        await expect(filled).toHaveCSS("background-color", SELECTED_ROW);
    });

    test("shows a 48px header with a hairline under it, and no avatar", async ({ page }) => {
        const header = roomHeader(page);
        await expect(header).toHaveJSProperty("offsetHeight", 48);
        await expect(header).toHaveCSS("border-bottom-width", "1px");
        await expect(header).toHaveCSS("border-bottom-color", HAIRLINE);
        await expect(header.locator("> .mx_BaseAvatar")).toBeHidden();
        await expect(page.getByRole("heading", { name: "大厅", level: 1 })).toHaveCSS("font-size", "15px");
    });

    test("keeps the Matrix ID beside a name that another member shares", async ({ page, app, homeserver }) => {
        // Two members are both called "Ming": Element then shows each one's Matrix ID, and Signal must not hide them.
        const first = new Bot(page, homeserver, { displayName: "Ming", userIdPrefix: "ming_mod_" });
        const second = new Bot(page, homeserver, { displayName: "Ming", userIdPrefix: "ming_two_" });
        const firstId = await (await first.prepareClient()).evaluate((client) => client.getSafeUserId());
        const secondId = await (await second.prepareClient()).evaluate((client) => client.getSafeUserId());
        const roomId = await app.client.createRoom({ name: "同名", invite: [firstId, secondId] });
        await first.awaitRoomMembership(roomId);
        await second.awaitRoomMembership(roomId);
        await first.sendMessage(roomId, "第一个 Ming");
        await second.sendMessage(roomId, "第二个 Ming");
        await page.goto(`/#/room/${roomId}`);

        await expect(tileOf(page, "第一个 Ming").getByText(firstId)).toBeVisible();
        await expect(tileOf(page, "第二个 Ming").getByText(secondId)).toBeVisible();
    });

    test("puts a day label at the left edge with a hairline after it", async ({ page }) => {
        // The test room only has today's messages, so there is no day change to show. Draw Element's separator
        // (a flex row of rules around a label; see TimelineSeparator) in front of the first message instead.
        const tile = tileOf(page, "房间密码还是老的");
        await tile.evaluate((el) => {
            const separator = document.createElement("div");
            separator.className = "mx_TimelineSeparator";
            separator.setAttribute("role", "separator");
            separator.setAttribute("aria-label", "Yesterday");
            separator.style.display = "flex";
            // The label's box is padded 25px and its heading has no margin, as in the real component's stylesheet,
            // which sits in the shared-components layer, below the theme's.
            separator.innerHTML =
                "<style>@layer shared-components { ._content_stub { padding: 0 25px } ._content_stub h2 { margin: 0; font-size: inherit } }</style>" +
                '<hr role="none"><div class="_content_stub"><h2>Yesterday</h2></div><hr role="none">';
            el.parentElement!.insertBefore(separator, el);
        });
        const separator = page.getByRole("separator", { name: "Yesterday" });
        const heading = separator.getByRole("heading");
        await expect(separator.locator("hr").first()).toBeHidden();
        await expect(separator.locator("hr").last()).toBeVisible();
        await expect(heading).toHaveCSS("font-family", /Geist Mono/);
        await expect(heading).toHaveCSS("color", META_TEXT);
    });

    test("boxes the composer in a 2px-radius border that lights up on focus", async ({ page }) => {
        const field = composerField(page);
        const textbox = page.getByRole("textbox", { name: /^Send an? .*message…$/ });
        await expect(field).toHaveCSS("border-top-left-radius", "2px");
        await expect(field).toHaveCSS("border-top-width", "1px");

        await textbox.blur();
        await expect(field).not.toHaveCSS("border-top-color", SIGNAL);
        await textbox.focus();
        await expect(field).toHaveCSS("border-top-color", SIGNAL);
    });

    test("shows the member panel at 248px with square rows", async ({ page }) => {
        await openMemberList(page);
        // The panel's resizable wrapper is the box that gets the width; it has no role.
        await expect(page.locator(".mx_RightPanel_ResizeWrapper")).toHaveJSProperty("offsetWidth", 248);

        const ming = page.getByRole("option", { name: "Ming" });
        await expect(ming).toHaveCSS("border-top-left-radius", "2px");
        await expect(ming.locator(".mx_BaseAvatar")).toBeHidden();
    });

    test("fades panes in on entry and keeps still when motion is reduced", async ({ page }) => {
        await expect(roomHeader(page)).toHaveCSS("animation-name", "mx_signal_fade");
        await expect(roomHeader(page)).toHaveCSS("animation-duration", "0.16s");

        await page.emulateMedia({ reducedMotion: "reduce" });
        await expect(roomHeader(page)).toHaveCSS("animation-name", "none");
    });

    test("changes hover colours with no transition", async ({ page }) => {
        const filled = page.getByRole("option", { name: "大厅" }).locator("> div");
        await expect(filled).toHaveCSS("transition-duration", "0s");
    });
});

test.describe("Other themes", () => {
    test("do not get Signal's layout", async ({ page, app }) => {
        const header = roomHeader(page);
        await expect(header).toHaveJSProperty("offsetHeight", 48);

        // Ink is a different theme; pick it the way a user does.
        const settings = await app.settings.openUserSettings("Appearance");
        await settings.getByRole("radio", { name: "Ink" }).click();
        await expect(page.locator("body")).toHaveAttribute("data-babacom-theme", "ink");
        await app.settings.closeDialog();
        await settle(page);

        await expect(header).not.toHaveJSProperty("offsetHeight", 48);
        await expect(page.locator(".mx_RoomListPanel")).not.toHaveJSProperty("offsetWidth", 208);
        await expect(composerField(page)).not.toHaveCSS("border-top-left-radius", "2px");
    });

    test("lose the layout when the theme attribute is removed", async ({ page }) => {
        const header = roomHeader(page);
        await expect(header).toHaveJSProperty("offsetHeight", 48);
        await page.evaluate(() => delete document.body.dataset.babacomTheme);
        await expect(header).not.toHaveJSProperty("offsetHeight", 48);
        await expect(page.locator(".mx_RoomListPanel")).not.toHaveJSProperty("offsetWidth", 208);
        await expect(tileOf(page, "房间密码还是老的").getByTitle(channel.mingId)).toBeVisible();
        // With no BabaCom theme, Element's own room-list avatars show. Every BabaCom theme hides them, so this is
        // checked here rather than under another theme.
        await expect(page.getByRole("option", { name: "大厅" }).locator(".mx_BaseAvatar")).toBeVisible();
    });
});
