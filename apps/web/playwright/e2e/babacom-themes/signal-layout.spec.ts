/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import { type Locator, type Page } from "@playwright/test";

import babacomConfig from "../../../config.babacom.json" with { type: "json" };
import { expect, test } from "../../element-web-test";
import { SettingLevel } from "../../../src/settings/SettingLevel";
import { Layout } from "../../../src/settings/enums/Layout";
import { Bot } from "../../pages/bot";
import { openTextChannel, settle, type TextChannel } from "./text-channel";

/**
 * Signal's layout (docs/babacom-themes/signal.md): column widths, the IRC timeline grid, the header, the composer,
 * the member panel and motion, each as the computed style the spec promises. Colours and fonts are covered by
 * babacom-themes.spec.ts.
 *
 * Signal's message layout is IRC. Until the layout follows the theme, the test sets it the way a user would.
 */
test.use({
    displayName: "Jack",
    config: {
        default_theme: "custom-Signal",
        setting_defaults: { ...babacomConfig.setting_defaults, language: "en" },
    },
});

// Compound token values of the Signal theme, as the browser reports them.
const SECONDARY_TEXT = "rgb(163, 172, 180)";
const META_TEXT = "rgb(138, 148, 156)";
const SELECTED_ROW = "rgb(24, 28, 32)";
const HAIRLINE = "rgb(30, 36, 40)";
const SIGNAL = "rgb(198, 242, 78)";

let channel: TextChannel;

test.beforeEach(async ({ page, app, homeserver, user: _user }) => {
    channel = await openTextChannel(page, app, homeserver);
    await app.settings.setValue("layout", null, SettingLevel.DEVICE, Layout.IRC);
    await settle(page);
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
    test("is the chosen theme, with Element's IRC layout", async ({ page }) => {
        await expect(page.locator("body")).toHaveAttribute("data-babacom-theme", "signal");
        await expect(page.locator(".mx_IRCLayout")).toBeVisible();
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

    test("sets each message on one 28px row of time / name / text columns", async ({ page }) => {
        const tile = tileOf(page, "房间密码还是老的");
        const time = tile.getByRole("link").first();
        const sender = tile.getByText("Ming", { exact: true });
        const body = tile.getByText("房间密码还是老的");

        await expect(time).toHaveText(/^\d{1,2}:\d{2}/);
        // The sender's avatar button, which Element titles with the Matrix ID, is gone.
        await expect(tile.getByTitle(channel.mingId)).toBeHidden();
        await expect(tile).toHaveJSProperty("offsetHeight", 28);

        const timeBox = (await time.boundingBox())!;
        const bodyBox = (await body.boundingBox())!;
        const senderBox = (await sender.boundingBox())!;
        const idBox = (await tile.getByText(channel.mingId, { exact: true }).boundingBox())!;
        // 44 + 12 time column, 192 + 12 name column: the text starts 260px from the time's left edge.
        expect(bodyBox.x - timeBox.x).toBe(260);
        // Name, then Matrix ID, flush right in the name column, which ends 12px before the text.
        expect(Math.abs(bodyBox.x - 12 - (idBox.x + idBox.width))).toBeLessThan(1);
        expect(senderBox.x + senderBox.width).toBeLessThan(idBox.x);
        // The name column is the sender slot around the name, which has only a test id.
        await expect(tile.getByTestId("event-tile-slot-sender")).toHaveJSProperty("offsetWidth", 192);
    });

    test("writes times in mono meta grey and names in secondary grey", async ({ page }) => {
        const tile = tileOf(page, "Ich bin da");
        const time = tile.getByRole("link").first();
        const sender = tile.getByText("Lena", { exact: true });

        await expect(time).toHaveCSS("font-family", /Geist Mono/);
        await expect(time).toHaveCSS("font-variant-numeric", "tabular-nums");
        await expect(time).toHaveCSS("color", META_TEXT);
        await expect(sender).toHaveCSS("color", SECONDARY_TEXT);
        await expect(sender).toHaveCSS("font-weight", "600");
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

    test("keeps the name column 192px for every row in a room where names collide, truncating the ID on one 28px row", async ({
        page,
        app,
        homeserver,
    }) => {
        const first = new Bot(page, homeserver, { displayName: "Ming", userIdPrefix: "ming_a_" });
        // A localpart far wider than the name column, so that the ID has to truncate.
        const second = new Bot(page, homeserver, { displayName: "Ming", userIdPrefix: `ming_${"long_".repeat(24)}` });
        const firstId = await (await first.prepareClient()).evaluate((client) => client.getSafeUserId());
        const secondId = await (await second.prepareClient()).evaluate((client) => client.getSafeUserId());
        const roomId = await app.client.createRoom({ name: "同名", invite: [firstId, secondId] });
        await first.awaitRoomMembership(roomId);
        await second.awaitRoomMembership(roomId);
        await first.sendMessage(roomId, "第一个 Ming");
        await second.sendMessage(roomId, "第二个 Ming");
        await app.client.sendMessage(roomId, { body: "我是 Jack", msgtype: "m.text" });
        await page.goto(`/#/room/${roomId}`);

        const tile = tileOf(page, "第二个 Ming");
        // Only the class tells the ID's span from the name's: both are plain spans.
        const id = tile.locator(".mx_DisambiguatedProfile_mxid");
        await expect(id).toHaveText(secondId);
        await expect(id).toBeVisible();
        expect((await id.boundingBox())!.width).toBeGreaterThan(80);
        await expect(id).toHaveCSS("color", META_TEXT);
        await expect(id).toHaveCSS("font-family", /Geist Mono/);
        await expect(id).toHaveCSS("text-overflow", "ellipsis");
        await expect(id).toHaveCSS("white-space", "nowrap");
        expect(await id.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);

        // The ID shares the name's 20px line and the row stays 28px tall.
        await expect(id.locator("..")).toHaveJSProperty("offsetHeight", 20);
        await expect(tile).toHaveJSProperty("offsetHeight", 28);
        await expect(tileOf(page, "第一个 Ming")).toHaveJSProperty("offsetHeight", 28);

        // The name column is one width for every row, so the text column stays on one line down the timeline.
        const bodyX = async (text: string): Promise<number> =>
            (await tileOf(page, text).getByText(text).boundingBox())!.x;
        const textX = await bodyX("第二个 Ming");
        expect(await bodyX("第一个 Ming")).toBe(textX);
        expect(await bodyX("我是 Jack")).toBe(textX);
        // Time 44 + gap 12 + name column 192 + gap 12.
        expect(textX - (await tile.boundingBox())!.x).toBe(260);
    });

    test("puts a day label in the time column with a hairline after it", async ({ page }) => {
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
        const labelBox = (await heading.boundingBox())!;
        const timeBox = (await tileOf(page, "房间密码还是老的").getByRole("link").first().boundingBox())!;
        expect(labelBox.x).toBe(timeBox.x);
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
        await expect(tileOf(page, "房间密码还是老的")).toHaveCSS("animation-name", "mx_signal_rise");

        await page.emulateMedia({ reducedMotion: "reduce" });
        await expect(roomHeader(page)).toHaveCSS("animation-name", "none");
        await expect(tileOf(page, "房间密码还是老的")).toHaveCSS("animation-name", "none");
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
