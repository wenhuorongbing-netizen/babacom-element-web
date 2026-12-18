/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import { type Locator, type Page } from "@playwright/test";

import babacomConfig from "../../../config.babacom.json" with { type: "json" };
import { expect, test } from "../../element-web-test";
import { SettingLevel } from "../../../src/settings/SettingLevel";
import { Bot } from "../../pages/bot";
import { openTextChannel, settle, type TextChannel } from "./text-channel";

/**
 * Ink's layout (docs/babacom-themes/ink.md): one 680px reading column, the serif title over a 2px rule, bylines with
 * the time at the column's right edge, no avatars, square corners, and a closed member panel that opens at 300px.
 * Colours and fonts are covered by babacom-themes.spec.ts.
 */
test.use({
    displayName: "Jack",
    config: {
        default_theme: babacomConfig.default_theme,
        setting_defaults: { ...babacomConfig.setting_defaults, language: "en" },
    },
});

const INK = "rgb(20, 20, 18)";
const SELECTED_ROW = "rgb(228, 227, 219)";
const SECONDARY_TEXT = "rgb(94, 93, 87)";

let channel: TextChannel;

test.beforeEach(async ({ page, app, homeserver, user: _user }) => {
    channel = await openTextChannel(page, app, homeserver);
    // Ink is not the default theme and layout does not follow the theme yet: choose both the way a user does.
    const settings = await app.settings.openUserSettings("Appearance");
    await settings.getByRole("radio", { name: "Ink" }).click();
    await app.settings.closeDialog();
    await app.settings.setValue("layout", null, SettingLevel.DEVICE, "group");
    await app.settings.setValue("useCompactLayout", null, SettingLevel.DEVICE, false);
    await settle(page);
});

function tileOf(page: Page, text: string): Locator {
    return page.getByRole("listitem").filter({ hasText: text });
}

/** The room header bar. Only its class identifies it: the bar is a `header` that has no landmark role here. */
function roomHeader(page: Page): Locator {
    return page.locator("header.mx_RoomHeader");
}

/** The composer's field. Only its class identifies it: the textbox sits inside the field with its buttons. */
function composerField(page: Page): Locator {
    return page.locator(".mx_MessageComposer_row");
}

test.describe("Ink layout", () => {
    test("is a light theme with the Ink id", async ({ page }) => {
        await expect(page.locator("body")).toHaveAttribute("data-babacom-theme", "ink");
    });

    test("holds the room list at 256px with 40px square rows and no avatars", async ({ page }) => {
        await expect(page.locator(".mx_RoomListPanel")).toHaveJSProperty("offsetWidth", 256);
        const row = page.getByRole("option", { name: "大厅" });
        await expect(row.locator(".mx_BaseAvatar")).toBeHidden();
        const filled = row.locator("> div");
        await expect(filled).toHaveJSProperty("offsetHeight", 40);
        await expect(filled).toHaveCSS("border-top-left-radius", "0px");
        await expect(filled).toHaveCSS("background-color", SELECTED_ROW);
    });

    test("shows the room name as a 64px serif title over a 2px ink rule", async ({ page }) => {
        const name = page.getByRole("heading", { name: "大厅", level: 1 });
        await expect(name).toHaveCSS("font-size", "64px");
        await expect(name).toHaveCSS("line-height", "72px");
        await expect(name).toHaveCSS("font-weight", "900");
        expect(await name.evaluate((el) => getComputedStyle(el).fontFamily)).toContain("Songti SC");

        const header = roomHeader(page);
        await expect(header).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
        await expect(header).toHaveCSS("border-bottom-width", "0px");
        await expect(header.locator("> .mx_BaseAvatar")).toBeHidden();
        // The rule is the header's ::after, which is as wide as the column and 2px of ink.
        const rule = await header.evaluate((el) => {
            const style = getComputedStyle(el, "::after");
            return { width: style.borderBottomWidth, color: style.borderBottomColor };
        });
        expect(rule).toEqual({ width: "2px", color: INK });
    });

    test("centres one 680px column shared by title, messages and composer", async ({ page }) => {
        const bodyBox = (await tileOf(page, "我九点准时上").getByText("我九点准时上").boundingBox())!;
        const fieldBox = (await composerField(page).boundingBox())!;
        const nameBox = (await page.getByRole("heading", { name: "大厅", level: 1 }).boundingBox())!;
        // The title and the composer share the column's left edge; message text starts after the 56px avatar gutter.
        expect(nameBox.x).toBe(fieldBox.x);
        expect(bodyBox.x - fieldBox.x).toBe(56);
        // The column is the timeline's width minus 48px or more at each side, and never wider than 680px.
        expect(fieldBox.width).toBeLessThanOrEqual(680);
        const timeline = (await page.locator(".mx_RoomView_MessageList").boundingBox())!;
        expect(Math.abs(fieldBox.x - timeline.x - (timeline.width - fieldBox.width) / 2)).toBeLessThan(2);
    });

    test("puts the avatar in the 56px gutter and the time at the column's right edge on the sender's row", async ({
        page,
    }) => {
        const tile = tileOf(page, "Ich bin da");
        // The sender's avatar button, which Element titles with the Matrix ID, sits inside the gutter.
        const avatar = tile.getByTitle(channel.lenaId);
        await expect(avatar).toBeVisible();
        const avatarBox = (await avatar.boundingBox())!;
        const columnBox = (await composerField(page).boundingBox())!;
        expect(avatarBox.x).toBeGreaterThanOrEqual(columnBox.x);
        expect(avatarBox.x + avatarBox.width).toBeLessThanOrEqual(columnBox.x + 56);

        const sender = tile.getByText("Lena", { exact: true });
        const time = tile.getByRole("link").first();
        await expect(sender).toHaveCSS("font-weight", "700");
        await expect(time).toHaveCSS("font-variant-numeric", "tabular-nums");
        await expect(tile.getByText("Ich bin da")).toHaveCSS("font-size", "16px");
        await expect(tile.getByText("Ich bin da")).toHaveCSS("line-height", "28px");

        const timeBox = (await time.boundingBox())!;
        const senderBox = (await sender.boundingBox())!;
        const fieldBox = (await composerField(page).boundingBox())!;
        expect(Math.abs(timeBox.x + timeBox.width - (fieldBox.x + fieldBox.width))).toBeLessThan(2);
        expect(Math.abs(timeBox.y + timeBox.height / 2 - (senderBox.y + senderBox.height / 2))).toBeLessThan(4);
    });

    test("sets a colliding name's Matrix ID after the bold name and cuts it off before it reaches the time", async ({
        page,
        homeserver,
        app,
    }) => {
        // A second "Ming" with a localpart far wider than the column, so that the ID has to truncate.
        const namesake = new Bot(page, homeserver, { displayName: "Ming", userIdPrefix: `ming_${"long_".repeat(24)}` });
        const namesakeId = await (await namesake.prepareClient()).evaluate((client) => client.getSafeUserId());
        await app.client.inviteUser(channel.roomId, namesakeId);
        await namesake.awaitRoomMembership(channel.roomId);
        await namesake.sendMessage(channel.roomId, "我也叫 Ming，别搞混了");

        const tile = tileOf(page, "我也叫 Ming，别搞混了");
        const name = tile.getByText("Ming", { exact: true });
        const time = tile.getByRole("link").first();
        // Only the class tells the ID's span from the name's: both are plain spans.
        const id = tile.locator(".mx_DisambiguatedProfile_mxid");
        await expect(id).toHaveText(namesakeId);

        await expect(name).toHaveCSS("font-weight", "700");
        await expect(id).toHaveCSS("color", SECONDARY_TEXT);
        await expect(id).toHaveCSS("text-overflow", "ellipsis");
        await expect(id).toHaveCSS("white-space", "nowrap");
        // The sender line is the span's parent, and it stays one 20px line however long the ID is.
        const line = id.locator("..");
        await expect(line).toHaveJSProperty("offsetHeight", 20);

        const nameBox = (await name.boundingBox())!;
        const idBox = (await id.boundingBox())!;
        const timeBox = (await time.boundingBox())!;
        const fieldBox = (await composerField(page).boundingBox())!;
        // 8px between the name and the ID, on one row.
        expect(idBox.x - (nameBox.x + nameBox.width)).toBe(8);
        expect(Math.abs(idBox.y - nameBox.y)).toBeLessThan(2);
        // The ID is cut off with room to spare before the time, and the time stays at the column's edge.
        expect(await id.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
        expect(idBox.x + idBox.width).toBeLessThanOrEqual(timeBox.x - 8);
        expect(Math.abs(timeBox.x + timeBox.width - (fieldBox.x + fieldBox.width))).toBeLessThan(2);
    });

    test("puts 32px between messages from different people", async ({ page }) => {
        await expect(tileOf(page, "Ich bin da").getByText("Lena", { exact: true })).toBeVisible();
        await expect(tileOf(page, "Ich bin da")).toHaveCSS("padding-top", "32px");
    });

    test("draws the composer as a 2px ink rule over a borderless field", async ({ page }) => {
        const field = composerField(page);
        await expect(field).toHaveCSS("border-top-width", "2px");
        await expect(field).toHaveCSS("border-top-color", INK);
        await expect(field).toHaveCSS("border-bottom-width", "0px");
        await expect(field).toHaveCSS("border-left-width", "0px");
        await expect(field).toHaveCSS("border-top-left-radius", "0px");
        await expect(field).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    });

    test("keeps the member panel closed until asked, then shows it 300px wide with a 2px left rule", async ({
        page,
    }) => {
        await expect(page.locator(".mx_RightPanel")).toHaveCount(0);
        await page.getByRole("button", { name: "Room info" }).first().click();
        await page.getByRole("menuitem", { name: "People" }).click();

        await expect(page.locator(".mx_RightPanel_ResizeWrapper")).toHaveJSProperty("offsetWidth", 300);
        const panel = page.locator(".mx_RightPanel");
        await expect(panel).toHaveCSS("border-left-width", "2px");
        await expect(panel).toHaveCSS("border-left-color", INK);

        const ming = page.getByRole("option", { name: "Ming" });
        await expect(ming).toHaveCSS("border-top-left-radius", "0px");
        await expect(ming.locator(".mx_BaseAvatar")).toBeHidden();
    });

    test("rises content in on entry and keeps still when motion is reduced", async ({ page }) => {
        await expect(roomHeader(page)).toHaveCSS("animation-name", "mx_ink_rise");
        await expect(roomHeader(page)).toHaveCSS("animation-duration", "0.56s");
        await page.emulateMedia({ reducedMotion: "reduce" });
        await expect(roomHeader(page)).toHaveCSS("animation-name", "none");
    });
});

test.describe("Other themes", () => {
    test("do not get Ink's layout", async ({ page, app }) => {
        const name = page.getByRole("heading", { name: "大厅", level: 1 });
        await expect(name).toHaveCSS("font-size", "64px");

        const settings = await app.settings.openUserSettings("Appearance");
        await settings.getByRole("radio", { name: "Ember Den" }).click();
        await expect(page.locator("body")).toHaveAttribute("data-babacom-theme", "ember");
        await app.settings.closeDialog();
        await settle(page);

        await expect(name).not.toHaveCSS("font-size", "64px");
        await expect(page.locator(".mx_RoomListPanel")).not.toHaveJSProperty("offsetWidth", 256);
        await expect(composerField(page)).not.toHaveCSS("border-top-width", "2px");
    });

    test("lose the layout when the theme attribute is removed", async ({ page }) => {
        const name = page.getByRole("heading", { name: "大厅", level: 1 });
        await expect(name).toHaveCSS("font-size", "64px");
        await page.evaluate(() => delete document.body.dataset.babacomTheme);
        await expect(name).not.toHaveCSS("font-size", "64px");
        await expect(tileOf(page, "房间密码还是老的").getByTitle(channel.mingId)).toBeVisible();
    });
});
