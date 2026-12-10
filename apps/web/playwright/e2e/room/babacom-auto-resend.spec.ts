/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import { type APIRequestContext, type Locator, type Page } from "@playwright/test";

import { test, expect } from "../../element-web-test";
import { type ElementAppPage } from "../../pages/ElementAppPage";
import { type HomeserverInstance } from "../../plugins/homeserver";

/**
 * BabaCom Alpha 5, text chat: "no message lost, none doubled" also holds for what Alice types while she is cut off.
 * Once her client is back in contact with the server the message goes out by itself, with no click on "Retry all".
 */

const ROOM_NAME = "Game night";

/** The text messages of `roomId` in the order the server keeps them, as `token`'s owner sees them. */
async function serverBodies(
    request: APIRequestContext,
    homeserver: HomeserverInstance,
    token: string,
    roomId: string,
): Promise<string[]> {
    const response = await request.get(
        `${homeserver.baseUrl}/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/messages?dir=b&limit=200`,
        { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(response.status()).toBe(200);
    const { chunk } = (await response.json()) as { chunk: { type: string; content: { body?: unknown } }[] };
    return chunk
        .filter((event) => event.type === "m.room.message" && typeof event.content.body === "string")
        .map((event) => event.content.body as string)
        .reverse();
}

/** The tile that holds `text`. */
function tileWith(page: Page, text: string): Locator {
    return page
        .locator(".mx_RoomView_MessageList .mx_EventTile[data-event-id]")
        .filter({ has: page.locator(".mx_EventTile_body") })
        .filter({ hasText: text });
}

async function sendInComposer(app: ElementAppPage, text: string): Promise<void> {
    const composer = app.getComposerField();
    await composer.fill(text);
    await composer.press("Enter");
}

test.describe("BabaCom automatic resend", () => {
    test.use({ displayName: "Alice", botCreateOpts: { displayName: "Bob" } });

    test("sends what Alice typed while cut off by itself, once, when the connection is back", async ({
        page,
        app,
        bot,
        homeserver,
        request,
        context,
    }) => {
        test.slow();
        const roomId = await app.client.createRoom({ name: ROOM_NAME, invite: [bot.credentials!.userId] });
        await bot.awaitRoomMembership(roomId);
        await app.viewRoomById(roomId);
        const aliceToken = await app.client.evaluate((cli) => cli.getAccessToken()!);
        const bobToken = await bot.evaluate((cli) => cli.getAccessToken()!);

        await context.setOffline(true);
        await expect
            .poll(() => app.client.evaluate((cli) => cli.getSyncState()), { timeout: 60_000 })
            .not.toBe("SYNCING");
        await sendInComposer(app, "typed offline");

        // The failure is in front of Alice, and nothing reached the server.
        const banner = page.getByRole("region", { name: "Room status bar" });
        await expect(banner).toBeVisible({ timeout: 60_000 });
        await expect(banner.getByRole("button", { name: "Retry all" })).toBeVisible();
        await expect(tileWith(page, "typed offline")).toHaveCount(1);
        expect(await serverBodies(request, homeserver, aliceToken, roomId)).toEqual([]);

        // Alice comes back online and does nothing else.
        await context.setOffline(false);

        await expect(tileWith(page, "typed offline").getByRole("status")).toHaveAccessibleName(
            "Your message was sent",
            { timeout: 60_000 },
        );
        await expect(banner).not.toBeVisible();
        await expect(tileWith(page, "typed offline")).toHaveCount(1);
        // One copy on the server, and Bob receives it once.
        expect(await serverBodies(request, homeserver, aliceToken, roomId)).toEqual(["typed offline"]);
        expect(await serverBodies(request, homeserver, bobToken, roomId)).toEqual(["typed offline"]);
        await expect
            .poll(() =>
                bot.evaluate(
                    (cli, roomId) =>
                        cli
                            .getRoom(roomId)
                            ?.getLiveTimeline()
                            .getEvents()
                            .filter((ev) => ev.getContent().body === "typed offline").length,
                    roomId,
                ),
            )
            .toBe(1);
    });
});
