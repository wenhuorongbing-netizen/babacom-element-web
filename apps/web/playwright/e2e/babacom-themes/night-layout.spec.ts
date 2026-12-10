/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import { type Locator, type Page } from "@playwright/test";

import babacomConfig from "../../../config.babacom.json" with { type: "json" };
import { expect, test } from "../../element-web-test";
import { Bot } from "../../pages/bot";
import { chooseThemeAndLayout, openTextChannel, settle, type TextChannel } from "./text-channel";

/**
 * Night's layout (docs/babacom-themes/night.md): the floating sheet, the room list, the large room name, bubble
 * messages with their sender line above, the composer, the member rail and motion, each as the computed style the
 * spec promises. Colours and fonts are covered by babacom-themes.spec.ts.
 *
 * Night uses Element's bubble layout. "Layout follows theme" is not part of this branch, so every test picks the
 * theme and the layout in Appearance settings, as a user does.
 *
 * Locators go by role and name. Where only a class identifies a layout box (a column, a header bar, the composer
 * field), the line says so: those boxes have no role of their own.
 */
test.use({
    displayName: "Jack",
    config: {
        default_theme: babacomConfig.default_theme,
        setting_defaults: babacomConfig.setting_defaults,
    },
});

// Compound token values of the Night theme, as the browser reports them.
const GROUND = "rgb(8, 9, 11)";
const SHEET = "rgb(14, 16, 20)";
const RAISED = "rgb(23, 26, 32)";
const OWN_BUBBLE = "rgb(33, 44, 58)";
const SECONDARY_TEXT = "rgb(163, 169, 181)";
const TERTIARY_TEXT = "rgb(139, 145, 158)";
const BOUNDARY = "rgb(102, 109, 122)";
const MINT = "rgb(98, 242, 196)";

let channel: TextChannel;

test.beforeEach(async ({ page, app, homeserver, user: _user }) => {
    channel = await openTextChannel(page, app, homeserver);
    await chooseThemeAndLayout(page, app, "Night", "Message bubbles");
});

/** The tile holding a message, which is a list item in the timeline. */
function tileOf(page: Page, text: string): Locator {
    return page.getByRole("listitem").filter({ hasText: text });
}

/** A tile's bubble. Only its class identifies it: the bubble is the tile's message line, a `div` with no role. */
function bubbleOf(page: Page, text: string): Locator {
    return tileOf(page, text).locator(".mx_EventTile_line");
}

/** The sheet: the room's header, timeline and composer in one column. It has no role of its own. */
function sheet(page: Page): Locator {
    return page.locator(".mx_RoomView_body");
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

test.describe("Night layout", () => {
    test("shows messages as bubbles under the Night theme", async ({ page }) => {
        await expect(page.locator("body")).toHaveAttribute("data-babacom-theme", "night");
        await expect(sheet(page)).toHaveAttribute("data-layout", "bubble");
    });

    test("holds the room list at 240px with 40px rows, 12px corners and no avatars", async ({ page }) => {
        // The panel is a column with no role of its own.
        await expect(page.locator(".mx_RoomListPanel")).toHaveJSProperty("offsetWidth", 240);

        const row = page.getByRole("option", { name: "大厅" });
        await expect(row.locator(".mx_BaseAvatar")).toBeHidden();
        // The row's filled box is the item's only child.
        const filled = row.locator("> div");
        await expect(filled).toHaveJSProperty("offsetHeight", 40);
        await expect(filled).toHaveCSS("border-top-left-radius", "12px");
        // The open room is the raised row.
        await expect(filled).toHaveCSS("background-color", RAISED);
    });

    test("floats the timeline as a 20px-rounded sheet above the ground", async ({ page }) => {
        const body = sheet(page);
        await expect(body).toHaveCSS("background-color", SHEET);
        await expect(body).toHaveCSS("border-top-left-radius", "20px");
        await expect(body).toHaveCSS("border-bottom-right-radius", "20px");
        await expect(body).toHaveCSS("margin-top", "8px");
        await expect(body).toHaveCSS("margin-bottom", "8px");
        // The sheet is a card on the window ground, with no line around it.
        await expect(body).toHaveCSS("border-top-width", "0px");
        await expect(page.locator(".mx_MainSplit")).toHaveCSS("background-color", GROUND);

        const box = (await body.boundingBox())!;
        expect(box.y).toBe(8);
        expect(box.y + box.height).toBe(800 - 8);
    });

    test("shows the room name as a 48px headline on the sheet, with no bar", async ({ page }) => {
        const header = roomHeader(page);
        await expect(header).toHaveCSS("border-bottom-width", "0px");
        await expect(header).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");

        const name = page.getByRole("heading", { name: "大厅", level: 1 });
        await expect(name).toHaveCSS("font-size", "48px");
        await expect(name).toHaveCSS("line-height", "56px");
        await expect(name).toHaveCSS("font-weight", "600");
        await expect(name).toHaveCSS("letter-spacing", "-0.96px");
        // Large names replace avatars: the avatar button beside the name is gone.
        await expect(header.locator("> .mx_BaseAvatar")).toBeHidden();
    });

    test("draws others' bubbles on the left with a 6px tail and no avatar", async ({ page }) => {
        const tile = tileOf(page, "房间密码还是老的");
        const bubble = bubbleOf(page, "房间密码还是老的");

        // The sender's avatar button, which Element titles with the Matrix ID, is gone.
        await expect(tile.getByTitle(channel.mingId)).toBeHidden();

        await expect(bubble).toHaveCSS("background-color", RAISED);
        await expect(bubble).toHaveCSS("border-top-left-radius", "20px");
        await expect(bubble).toHaveCSS("border-top-right-radius", "20px");
        await expect(bubble).toHaveCSS("border-bottom-right-radius", "20px");
        await expect(bubble).toHaveCSS("border-bottom-left-radius", "6px");

        const body = tile.getByText("房间密码还是老的");
        await expect(body).toHaveCSS("font-size", "16px");
        await expect(body).toHaveCSS("line-height", "26px");

        // The bubble starts at the sheet's 36px inset and never grows past 72% of the column.
        const sheetBox = (await sheet(page).boundingBox())!;
        const bubbleBox = (await bubble.boundingBox())!;
        expect(bubbleBox.x - sheetBox.x).toBe(36);
        expect(bubbleBox.width).toBeLessThanOrEqual((sheetBox.width - 72) * 0.72 + 0.5);
    });

    test("draws own messages on the right with the tail at the bottom right", async ({ page }) => {
        const tile = tileOf(page, "我九点准时上");
        const bubble = bubbleOf(page, "我九点准时上");

        await expect(bubble).toHaveCSS("background-color", OWN_BUBBLE);
        await expect(bubble).toHaveCSS("border-top-left-radius", "20px");
        await expect(bubble).toHaveCSS("border-top-right-radius", "20px");
        await expect(bubble).toHaveCSS("border-bottom-left-radius", "20px");
        await expect(bubble).toHaveCSS("border-bottom-right-radius", "6px");
        // Own messages carry no name, and no avatar either.
        await expect(tile.getByText("Jack", { exact: true })).toBeHidden();
        await expect(tile.locator(".mx_BaseAvatar").first()).toBeHidden();

        const sheetBox = (await sheet(page).boundingBox())!;
        const bubbleBox = (await bubble.boundingBox())!;
        expect(sheetBox.x + sheetBox.width - (bubbleBox.x + bubbleBox.width)).toBe(36);
    });

    test("puts the sender and the time above an other's bubble", async ({ page }) => {
        const tile = tileOf(page, "Ich bin da");
        const bubble = bubbleOf(page, "Ich bin da");
        const sender = tile.getByText("Lena", { exact: true });
        const time = tile.getByRole("link").first();
        await expect(time).toHaveText(/^\d{1,2}:\d{2}/);

        await expect(sender).toHaveCSS("color", SECONDARY_TEXT);
        await expect(sender).toHaveCSS("font-size", "13px");
        await expect(sender).toHaveCSS("font-weight", "600");
        await expect(time).toHaveCSS("font-family", /IBM Plex Mono/);
        await expect(time).toHaveCSS("font-size", "11px");

        const senderBox = (await sender.boundingBox())!;
        const timeBox = (await time.boundingBox())!;
        const bubbleBox = (await bubble.boundingBox())!;
        // Same row as the name, and the whole row sits above the bubble, inside the tile's own height.
        expect(Math.abs(timeBox.y + timeBox.height / 2 - (senderBox.y + senderBox.height / 2))).toBeLessThan(2);
        expect(senderBox.y + senderBox.height).toBeLessThanOrEqual(bubbleBox.y);
        expect(timeBox.y + timeBox.height).toBeLessThanOrEqual(bubbleBox.y);
        // The name comes first, at the bubble's left edge, and the time after it, at the bubble's right edge.
        expect(senderBox.x - bubbleBox.x).toBeLessThanOrEqual(8);
        expect(senderBox.x + senderBox.width).toBeLessThanOrEqual(timeBox.x);
        expect(bubbleBox.x + bubbleBox.width - (timeBox.x + timeBox.width)).toBeLessThanOrEqual(8);
    });

    test("sets a colliding name's Matrix ID in muted mono on the sender line, cut off before it wraps", async ({
        page,
        homeserver,
        app,
    }) => {
        // A second "Ming" with a localpart far wider than a bubble, so that the ID has to truncate.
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
        await expect(id).toBeVisible();

        await expect(id).toHaveCSS("color", TERTIARY_TEXT);
        await expect(id).toHaveCSS("font-family", /IBM Plex Mono/);
        await expect(id).toHaveCSS("text-overflow", "ellipsis");
        await expect(id).toHaveCSS("white-space", "nowrap");
        // The sender line is the span's parent, and it stays one 18px line however long the ID is.
        const line = id.locator("..");
        await expect(line).toHaveJSProperty("offsetHeight", 18);

        const nameBox = (await name.boundingBox())!;
        const idBox = (await id.boundingBox())!;
        const timeBox = (await time.boundingBox())!;
        const tileBox = (await tile.boundingBox())!;
        // Left to right: name, 8px, Matrix ID, time, all on one row and nothing past the tile.
        expect(idBox.x - (nameBox.x + nameBox.width)).toBe(8);
        expect(nameBox.x + nameBox.width).toBeLessThanOrEqual(idBox.x);
        expect(idBox.x + idBox.width).toBeLessThanOrEqual(timeBox.x);
        expect(Math.abs(timeBox.y + timeBox.height / 2 - (nameBox.y + nameBox.height / 2))).toBeLessThan(2);
        expect(timeBox.x + timeBox.width).toBeLessThanOrEqual(tileBox.x + tileBox.width);
        expect(Math.abs(idBox.y + idBox.height / 2 - (nameBox.y + nameBox.height / 2))).toBeLessThan(4);
        expect(await id.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    });

    test("puts only the time above an own bubble, at its right edge", async ({ page }) => {
        const bubble = bubbleOf(page, "我九点准时上");
        const time = tileOf(page, "我九点准时上").getByRole("link").first();
        await expect(time).toHaveCSS("font-size", "11px");

        const timeBox = (await time.boundingBox())!;
        const bubbleBox = (await bubble.boundingBox())!;
        expect(timeBox.y + timeBox.height).toBeLessThanOrEqual(bubbleBox.y);
        expect(bubbleBox.x + bubbleBox.width - (timeBox.x + timeBox.width)).toBeLessThanOrEqual(8);
        expect(timeBox.x).toBeGreaterThan(bubbleBox.x);
    });

    test("puts 24px between messages from different people", async ({ page }) => {
        const first = tileOf(page, "房间密码还是老的");
        const second = tileOf(page, "Ich bin da");
        await expect(second).toHaveCSS("margin-top", "24px");

        // From the first bubble's bottom edge to the next sender line.
        const firstBox = (await bubbleOf(page, "房间密码还是老的").boundingBox())!;
        const nextName = (await second.getByText("Lena", { exact: true }).boundingBox())!;
        const gap = nextName.y - (firstBox.y + firstBox.height);
        expect(gap).toBeGreaterThanOrEqual(24);
        expect(gap).toBeLessThan(28);
        await expect(first).toBeVisible();
    });

    test("centres the day label in mono type without a rule", async ({ page }) => {
        const separator = page.locator(".mx_TimelineSeparator").first();
        await expect(separator.locator("hr").first()).toBeHidden();
        // A separator's children are presentational, so the label has no heading role to find it by.
        const label = separator.locator("h2");
        await expect(label).toHaveCSS("font-size", "12px");
        await expect(label).toHaveCSS("font-family", /IBM Plex Mono/);
        await expect(label).toHaveCSS("color", "rgb(139, 145, 158)");

        const sheetBox = (await sheet(page).boundingBox())!;
        const labelBox = (await label.boundingBox())!;
        expect(Math.abs(labelBox.x + labelBox.width / 2 - (sheetBox.x + sheetBox.width / 2))).toBeLessThan(2);
    });

    test("makes the composer a 56px field with a 16px radius and a mint focus border", async ({ page }) => {
        const field = composerField(page);
        const textbox = page.getByRole("textbox", { name: /^Send an? .*message…$/ });
        await expect(field).toHaveCSS("border-top-left-radius", "16px");
        await expect(field).toHaveCSS("border-top-width", "1px");
        await expect(field).toHaveCSS("border-top-color", BOUNDARY);
        await expect(field).toHaveJSProperty("offsetHeight", 56);

        // The field lines up with the bubbles' 36px inset.
        const sheetBox = (await sheet(page).boundingBox())!;
        const fieldBox = (await field.boundingBox())!;
        expect(fieldBox.x - sheetBox.x).toBe(36);

        await textbox.blur();
        await expect(field).not.toHaveCSS("border-top-color", MINT);
        await textbox.focus();
        await expect(field).toHaveCSS("border-top-color", MINT);
    });

    test("shows the member rail as 168px of names without avatars, on the ground", async ({ page }) => {
        await openMemberList(page);
        // The panel's resizable wrapper is the box that gets the width; it has no role.
        await expect(page.locator(".mx_RightPanel_ResizeWrapper")).toHaveJSProperty("offsetWidth", 168);
        await expect(page.locator(".mx_RightPanel")).toHaveCSS("background-color", GROUND);

        const ming = page.getByRole("option", { name: "Ming" });
        await expect(ming).toHaveJSProperty("offsetHeight", 40);
        await expect(ming).toHaveCSS("border-top-left-radius", "12px");
        await expect(ming.locator(".mx_BaseAvatar")).toBeHidden();
    });

    test("enters with motion and keeps still when motion is reduced", async ({ page }) => {
        await expect(sheet(page)).toHaveCSS("animation-name", "mx_night_sheet");
        await expect(sheet(page)).toHaveCSS("animation-duration", "0.56s");
        await expect(bubbleOf(page, "房间密码还是老的")).toHaveCSS("animation-name", "mx_night_in");
        await expect(bubbleOf(page, "我九点准时上")).toHaveCSS("animation-name", "mx_night_out");
        await expect(bubbleOf(page, "我九点准时上")).toHaveCSS("animation-duration", "0.44s");
        await expect(page.locator(".mx_MessageComposer")).toHaveCSS("animation-delay", "0.46s");
        await expect(page.getByRole("option", { name: "大厅" }).locator("> div")).toHaveCSS(
            "transition-duration",
            "0.18s",
        );

        await page.emulateMedia({ reducedMotion: "reduce" });
        await expect(sheet(page)).toHaveCSS("animation-name", "none");
        await expect(bubbleOf(page, "房间密码还是老的")).toHaveCSS("animation-name", "none");
        await expect(page.locator(".mx_MessageComposer")).toHaveCSS("animation-name", "none");
        await expect(page.getByRole("option", { name: "大厅" }).locator("> div")).toHaveCSS(
            "transition-duration",
            "0s",
        );
    });
});

test.describe("Other themes", () => {
    test("do not get Night's layout", async ({ page, app }) => {
        const bubble = bubbleOf(page, "房间密码还是老的");
        await expect(bubble).toHaveCSS("border-top-left-radius", "20px");

        // Ink is a different theme; pick it the way a user does. The bubble layout stays selected.
        await chooseThemeAndLayout(page, app, "Ink", "Message bubbles");
        await expect(page.locator("body")).toHaveAttribute("data-babacom-theme", "ink");
        await expect(sheet(page)).toHaveAttribute("data-layout", "bubble");

        await expect(bubble).not.toHaveCSS("border-top-left-radius", "20px");
        await expect(sheet(page)).not.toHaveCSS("border-top-left-radius", "20px");
        await expect(page.getByRole("heading", { name: "大厅", level: 1 })).not.toHaveCSS("font-size", "48px");
        await expect(page.locator(".mx_RoomListPanel")).not.toHaveJSProperty("offsetWidth", 240);
        await expect(composerField(page)).not.toHaveCSS("border-top-left-radius", "16px");
        await expect(tileOf(page, "房间密码还是老的").getByTitle(channel.mingId)).toBeVisible();
    });

    test("lose the layout when the theme attribute is removed", async ({ page }) => {
        await expect(sheet(page)).toHaveCSS("border-top-left-radius", "20px");
        await page.evaluate(() => delete document.body.dataset.babacomTheme);
        await settle(page);
        await expect(sheet(page)).not.toHaveCSS("border-top-left-radius", "20px");
        await expect(bubbleOf(page, "房间密码还是老的")).not.toHaveCSS("border-top-left-radius", "20px");
        await expect(page.locator(".mx_RoomListPanel")).not.toHaveJSProperty("offsetWidth", 240);
        // With no BabaCom theme, Element's own room-list avatars show. Every BabaCom theme hides them, so this is
        // checked here rather than under another theme.
        await expect(page.getByRole("option", { name: "大厅" }).locator(".mx_BaseAvatar")).toBeVisible();
        await expect(tileOf(page, "房间密码还是老的").getByTitle(channel.mingId)).toBeVisible();
    });
});
