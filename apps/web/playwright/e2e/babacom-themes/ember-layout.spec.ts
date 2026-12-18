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
 * Ember's layout (docs/babacom-themes/ember.md): column widths, the room header, the timeline's time gutter, the
 * composer, the member panel and motion, each as the computed style the spec promises. Colours and fonts are
 * covered by babacom-themes.spec.ts.
 *
 * Locators go by role and name. Where only a class identifies a layout box (a column, a header bar, the composer
 * field), the line says so: those boxes have no role of their own.
 */
test.use({
    displayName: "Jack",
    config: {
        default_theme: babacomConfig.default_theme,
        setting_defaults: { ...babacomConfig.setting_defaults, language: "en" },
    },
});

// Compound token values of the Ember theme, as the browser reports them.
const SECONDARY_TEXT = "rgb(184, 170, 153)";
const SELECTED_ROW = "rgb(58, 44, 32)";
const ACCENT = "rgb(232, 131, 58)";
const TERTIARY_TEXT = "rgb(150, 136, 120)";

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

test.describe("Ember layout", () => {
    test("is the default theme", async ({ page }) => {
        await expect(page.locator("body")).toHaveAttribute("data-babacom-theme", "ember");
    });

    test("holds the room list at 240px with 44px rows and no avatars", async ({ page }) => {
        // The panel is a column with no role of its own.
        await expect(page.locator(".mx_RoomListPanel")).toHaveJSProperty("offsetWidth", 240);

        const row = page.getByRole("option", { name: "大厅" });
        await expect(row.locator(".mx_BaseAvatar")).toBeHidden();
        // The row's filled box is the item's only child.
        const filled = row.locator("> div");
        await expect(filled).toHaveJSProperty("offsetHeight", 44);
        await expect(filled).toHaveCSS("border-top-left-radius", "6px");
        // The open room is the selected row, and nothing else on screen is orange.
        await expect(filled).toHaveCSS("background-color", SELECTED_ROW);
    });

    test("shows the room name as a 40px headline on the canvas, with no bar", async ({ page }) => {
        const header = roomHeader(page);
        await expect(header).toHaveJSProperty("offsetHeight", 96);
        await expect(header).toHaveCSS("border-bottom-width", "0px");
        await expect(header).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");

        const name = page.getByRole("heading", { name: "大厅", level: 1 });
        await expect(name).toHaveCSS("font-size", "40px");
        await expect(name).toHaveCSS("line-height", "48px");
        await expect(name).toHaveCSS("font-weight", "700");
        // The headline is the room's identity: the avatar button beside it is gone.
        await expect(header.locator("> .mx_BaseAvatar")).toBeHidden();
    });

    test("puts the avatar in a 56px gutter, the text after it and the time at the right edge", async ({ page }) => {
        const tile = tileOf(page, "房间密码还是老的");
        const time = tile.getByRole("link").first();
        await expect(time).toHaveText(/^\d{1,2}:\d{2}/);

        // The sender's avatar button, which Element titles with the Matrix ID.
        const avatar = tile.getByTitle(channel.mingId);
        await expect(avatar).toBeVisible();

        const tileBox = (await tile.boundingBox())!;
        const avatarBox = (await avatar.boundingBox())!;
        const timeBox = (await time.boundingBox())!;
        const bodyBox = (await tile.getByText("房间密码还是老的").boundingBox())!;
        const fieldBox = (await composerField(page).boundingBox())!;
        // The avatar fits inside the gutter, and the text starts 56px from the tile's edge, in line with the composer.
        expect(avatarBox.x).toBeGreaterThanOrEqual(tileBox.x);
        expect(avatarBox.x + avatarBox.width).toBeLessThanOrEqual(tileBox.x + 56);
        expect(bodyBox.x - tileBox.x).toBe(56);
        expect(Math.abs(bodyBox.x - fieldBox.x)).toBeLessThan(2);
        // The time ends at the right edge of the column, past the end of the text.
        expect(timeBox.x).toBeGreaterThan(bodyBox.x + bodyBox.width);
        expect(Math.abs(timeBox.x + timeBox.width - (fieldBox.x + fieldBox.width))).toBeLessThan(2);
    });

    test("shows each time on its sender's row, quietly", async ({ page }) => {
        const tile = tileOf(page, "Ich bin da");
        const time = tile.getByRole("link").first();
        const sender = tile.getByText("Lena", { exact: true });

        await expect(sender).toHaveCSS("color", SECONDARY_TEXT);
        await expect(sender).toHaveCSS("font-size", "13px");
        await expect(sender).toHaveCSS("font-weight", "600");
        await expect(time).toHaveCSS("font-size", "12px");
        await expect(time).toHaveCSS("font-variant-numeric", "tabular-nums");

        const timeBox = (await time.boundingBox())!;
        const senderBox = (await sender.boundingBox())!;
        expect(Math.abs(timeBox.y + timeBox.height / 2 - (senderBox.y + senderBox.height / 2))).toBeLessThan(2);
    });

    test("sets a colliding name's Matrix ID after it in tertiary text on a single line", async ({
        page,
        homeserver,
        app,
    }) => {
        // A second "Ming" with a localpart far wider than the timeline, so that the ID has to truncate.
        const namesake = new Bot(page, homeserver, { displayName: "Ming", userIdPrefix: `ming_${"long_".repeat(24)}` });
        const namesakeId = await (await namesake.prepareClient()).evaluate((client) => client.getSafeUserId());
        await app.client.inviteUser(channel.roomId, namesakeId);
        await namesake.awaitRoomMembership(channel.roomId);
        await namesake.sendMessage(channel.roomId, "我也叫 Ming，别搞混了");

        const tile = tileOf(page, "我也叫 Ming，别搞混了");
        const name = tile.getByText("Ming", { exact: true });
        // Only the class tells the ID's span from the name's: both are plain spans.
        const id = tile.locator(".mx_DisambiguatedProfile_mxid");
        await expect(id).toHaveText(namesakeId);

        await expect(id).toHaveCSS("color", TERTIARY_TEXT);
        await expect(id).toHaveCSS("text-overflow", "ellipsis");
        await expect(id).toHaveCSS("white-space", "nowrap");
        // The sender line is the span's parent, and it stays one 20px line however long the ID is.
        const line = id.locator("..");
        await expect(line).toHaveJSProperty("offsetHeight", 20);

        const nameBox = (await name.boundingBox())!;
        const idBox = (await id.boundingBox())!;
        const lineBox = (await line.boundingBox())!;
        // 8px between the name and the ID, both on the line's row, the ID cut off at the line's edge.
        expect(idBox.x - (nameBox.x + nameBox.width)).toBe(8);
        expect(Math.abs(idBox.y - nameBox.y)).toBeLessThan(2);
        expect(idBox.x + idBox.width).toBeLessThanOrEqual(lineBox.x + lineBox.width);
        expect(await id.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    });

    test("puts 20px between messages from different people", async ({ page }) => {
        const second = tileOf(page, "Ich bin da");
        const sender = second.getByText("Lena", { exact: true });
        // A tile that opens with a sender line is padded 20px above it, which is the gap after the previous message.
        await expect(sender).toBeVisible();
        await expect(second).toHaveCSS("padding-top", "20px");
    });

    test("puts a day label in the gutter instead of a rule", async ({ page }) => {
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
        await expect(separator.locator("hr").first()).toBeHidden();
        const labelBox = (await separator.getByRole("heading").boundingBox())!;
        const tileBox = (await tileOf(page, "房间密码还是老的").boundingBox())!;
        expect(labelBox.x).toBe(tileBox.x);
        await expect(separator.getByRole("heading")).toHaveCSS("font-size", "12px");
    });

    test("aligns the composer with the text column and lights its border on focus", async ({ page }) => {
        const field = composerField(page);
        const textbox = page.getByRole("textbox", { name: /^Send an? .*message…$/ });
        await expect(field).toHaveCSS("border-top-left-radius", "6px");
        await expect(field).toHaveCSS("border-top-width", "1px");
        await expect(field).toHaveJSProperty("offsetHeight", 56);

        const fieldBox = (await field.boundingBox())!;
        const bodyBox = (await tileOf(page, "我九点准时上").getByText("我九点准时上").boundingBox())!;
        expect(fieldBox.x).toBe(bodyBox.x);

        await textbox.blur();
        await expect(field).not.toHaveCSS("border-top-color", ACCENT);
        await textbox.focus();
        await expect(field).toHaveCSS("border-top-color", ACCENT);
    });

    test("shows the member panel as 240px of names without avatars", async ({ page }) => {
        await openMemberList(page);
        // The panel's resizable wrapper is the box that gets the width; it has no role.
        await expect(page.locator(".mx_RightPanel_ResizeWrapper")).toHaveJSProperty("offsetWidth", 240);

        const ming = page.getByRole("option", { name: "Ming" });
        await expect(ming).toHaveJSProperty("offsetHeight", 44);
        await expect(ming).toHaveCSS("border-bottom-width", "0px");
        await expect(ming).toHaveCSS("border-top-left-radius", "6px");
        await expect(ming.locator(".mx_BaseAvatar")).toBeHidden();
    });

    test("rises content in on entry and keeps still when motion is reduced", async ({ page }) => {
        await expect(roomHeader(page)).toHaveCSS("animation-name", "mx_ember_rise");
        await expect(roomHeader(page)).toHaveCSS("animation-duration", "0.48s");

        await page.emulateMedia({ reducedMotion: "reduce" });
        await expect(roomHeader(page)).toHaveCSS("animation-name", "none");
        await expect(composerField(page)).toHaveCSS("transition-duration", "0s");
    });
});

test.describe("Other themes", () => {
    test("do not get Ember's layout", async ({ page, app }) => {
        const header = roomHeader(page);
        await expect(header).toHaveJSProperty("offsetHeight", 96);

        // Ink is a different theme; pick it the way a user does.
        const settings = await app.settings.openUserSettings("Appearance");
        await settings.getByRole("radio", { name: "Ink" }).click();
        await expect(page.locator("body")).toHaveAttribute("data-babacom-theme", "ink");
        await app.settings.closeDialog();
        await settle(page);

        await expect(header).not.toHaveJSProperty("offsetHeight", 96);
        await expect(page.getByRole("heading", { name: "大厅", level: 1 })).not.toHaveCSS("font-size", "40px");
        await expect(page.locator(".mx_RoomListPanel")).not.toHaveJSProperty("offsetWidth", 240);
        await expect(composerField(page)).not.toHaveCSS("border-top-left-radius", "6px");
    });

    test("lose the layout when the theme attribute is removed", async ({ page }) => {
        const header = roomHeader(page);
        await expect(header).toHaveJSProperty("offsetHeight", 96);
        await page.evaluate(() => delete document.body.dataset.babacomTheme);
        await expect(header).not.toHaveJSProperty("offsetHeight", 96);
        await expect(page.locator(".mx_RoomListPanel")).not.toHaveJSProperty("offsetWidth", 240);
        // Element's own avatars are back. (Ink hides them, so the test above cannot check this after switching.)
        await expect(page.getByRole("option", { name: "大厅" }).locator(".mx_BaseAvatar")).toBeVisible();
        await expect(tileOf(page, "房间密码还是老的").getByTitle(channel.mingId)).toBeVisible();
    });
});
