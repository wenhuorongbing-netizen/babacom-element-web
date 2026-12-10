/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import { type Page } from "@playwright/test";

import { expect } from "../../element-web-test";
import { type ElementAppPage } from "../../pages/ElementAppPage";
import { Bot } from "../../pages/bot";
import { type HomeserverInstance } from "../../plugins/homeserver";

export interface TextChannel {
    roomId: string;
    /** Matrix IDs of the two other members. */
    mingId: string;
    lenaId: string;
}

/**
 * Opens a text channel the way the theme designs show one: a named room with a topic and three short messages from
 * three different people. Waits for the room's entrance animation to finish so that measurements are of the settled
 * layout. The signed-in user is the room's creator and must be called "Jack" by the test.
 */
export async function openTextChannel(
    page: Page,
    app: ElementAppPage,
    homeserver: HomeserverInstance,
): Promise<TextChannel> {
    const ming = new Bot(page, homeserver, { displayName: "Ming", userIdPrefix: "ming_" });
    const lena = new Bot(page, homeserver, { displayName: "Lena", userIdPrefix: "lena_" });
    const mingId = await (await ming.prepareClient()).evaluate((client) => client.getSafeUserId());
    const lenaId = await (await lena.prepareClient()).evaluate((client) => client.getSafeUserId());

    const roomId = await app.client.createRoom({
        name: "大厅",
        topic: "今晚 21:00 开打，先在这里集合",
        invite: [mingId, lenaId],
    });
    await ming.awaitRoomMembership(roomId);
    await lena.awaitRoomMembership(roomId);
    await ming.sendMessage(roomId, "房间密码还是老的，谁先进去开房？");
    await lena.sendMessage(roomId, "Ich bin da. 我来开，等我两分钟。");
    await app.client.sendMessage(roomId, { body: "我九点准时上。二队今晚谁来？", msgtype: "m.text" });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/#/room/${roomId}`);
    await expect(page.getByText("我九点准时上")).toBeVisible();
    await settle(page);
    return { roomId, mingId, lenaId };
}

/**
 * Waits for running CSS animations, such as the entrance, to end. An animation that is cancelled because its element
 * went away is as finished as one that ran out; loops are skipped, as they never end.
 */
export async function settle(page: Page): Promise<void> {
    await page.evaluate(() =>
        Promise.all(
            document
                .getAnimations()
                .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
                .map((animation) => animation.finished.catch(() => undefined)),
        ),
    );
}

/**
 * Picks a theme and a message layout in the Appearance settings, the way a user does, and waits for the room to
 * settle. The tests cannot rely on "layout follows theme" (it is not merged), so they set the layout explicitly.
 */
export async function chooseThemeAndLayout(
    page: Page,
    app: ElementAppPage,
    theme: string,
    layout: "Modern" | "Message bubbles" | "IRC (experimental)",
): Promise<void> {
    const settings = await app.settings.openUserSettings("Appearance");
    await settings.getByRole("radio", { name: theme }).click();
    await settings.getByRole("radio", { name: layout }).click();
    await app.settings.closeDialog();
    await settle(page);
}
