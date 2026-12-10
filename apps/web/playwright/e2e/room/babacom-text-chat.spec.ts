/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import { type APIRequestContext, type BrowserContext, type Locator, type Page } from "@playwright/test";

import { test, expect } from "../../element-web-test";
import { type Bot } from "../../pages/bot";
import { type ElementAppPage } from "../../pages/ElementAppPage";
import { type HomeserverInstance } from "../../plugins/homeserver";

/**
 * BabaCom Alpha 5, text chat. Upstream Element behaviour is what we ship, so these tests only pin down what the
 * upstream suite does not prove against a real Synapse and with a second member:
 *
 * - Markdown, edit, deleting your own message, an admin deleting another member's message, and a reply or mention
 *   as the other member receives it;
 * - after a lost connection no message is lost or doubled;
 * - the unread position (read marker, "Jump to first unread message.") is where the first unread message is.
 *
 * The room creator (Alice) is the admin. Bob is an ordinary member.
 */

const ROOM_NAME = "Game night";

/** What a deleted message shows as, alone or folded into the summary of the events next to it. */
const REMOVED = /Message deleted|removed a message/;

interface ServerMessage {
    eventId: string;
    body: string;
}

/** The access token of `bot`. */
function tokenOf(bot: Bot): Promise<string> {
    return bot.evaluate((cli) => cli.getAccessToken()!);
}

/**
 * The text messages of `roomId` in the order the server keeps them, as `token`'s owner sees them. Redacted messages
 * have no body any more and are left out.
 */
async function serverMessages(
    request: APIRequestContext,
    homeserver: HomeserverInstance,
    token: string,
    roomId: string,
): Promise<ServerMessage[]> {
    const response = await request.get(
        `${homeserver.baseUrl}/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/messages?dir=b&limit=200`,
        { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(response.status()).toBe(200);
    const { chunk } = (await response.json()) as { chunk: { type: string; event_id: string; content: any }[] };
    return chunk
        .filter((event) => event.type === "m.room.message" && typeof event.content.body === "string")
        .map((event) => ({ eventId: event.event_id, body: event.content.body as string }))
        .reverse();
}

/** Sends a text message as `token`'s owner straight through the client-server API, outside the browser. */
async function sendOutsideBrowser(
    request: APIRequestContext,
    homeserver: HomeserverInstance,
    token: string,
    roomId: string,
    body: string,
): Promise<string> {
    const response = await request.put(
        `${homeserver.baseUrl}/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/send/m.room.message/${crypto.randomUUID()}`,
        { headers: { Authorization: `Bearer ${token}` }, data: { msgtype: "m.text", body } },
    );
    expect(response.status()).toBe(200);
    return (await response.json()).event_id as string;
}

/** Cuts Alice's browser off from the network, and waits until the app has noticed. */
async function goOffline(app: ElementAppPage, context: BrowserContext): Promise<void> {
    await context.setOffline(true);
    await expect.poll(() => app.client.evaluate((cli) => cli.getSyncState()), { timeout: 60_000 }).not.toBe("SYNCING");
}

/** The message tiles of the open room that hold a message body. */
function messageTiles(page: Page): Locator {
    return page.locator(".mx_RoomView_MessageList .mx_EventTile[data-event-id]").filter({
        has: page.locator(".mx_EventTile_body"),
    });
}

/** The tile that holds `text`. */
function tileWith(page: Page, text: string | RegExp): Locator {
    return messageTiles(page).filter({ hasText: text });
}

async function sendInComposer(app: ElementAppPage, text: string): Promise<void> {
    const composer = app.getComposerField();
    await composer.fill(text);
    await composer.press("Enter");
}

/** Hovers `tile` and returns its message action bar. */
async function actionBar(page: Page, tile: Locator): Promise<Locator> {
    await tile.hover();
    return page.getByRole("toolbar", { name: "Message Actions" });
}

/** Removes `tile`'s message through the options menu and the confirmation dialog. */
async function removeMessage(page: Page, tile: Locator): Promise<void> {
    await (await actionBar(page, tile)).getByRole("button", { name: "Options" }).click();
    await page.getByRole("menuitem", { name: "Remove" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
}

test.describe("BabaCom text chat", () => {
    test.use({ displayName: "Alice", botCreateOpts: { displayName: "Bob" } });

    let roomId: string;

    test.beforeEach(async ({ app, bot }) => {
        roomId = await app.client.createRoom({ name: ROOM_NAME, invite: [bot.credentials!.userId] });
        await bot.awaitRoomMembership(roomId);
    });

    test("sends Markdown that Bob receives as formatted text", async ({ page, app, bot }) => {
        await app.viewRoomById(roomId);
        const markdown = "**bold** _italic_ `code` [BabaCom](https://example.org/)\n\n- one\n- two";
        await sendInComposer(app, markdown);

        const tile = tileWith(page, "BabaCom");
        await expect(tile.locator("strong", { hasText: "bold" })).toBeVisible();
        await expect(tile.locator("em", { hasText: "italic" })).toBeVisible();
        await expect(tile.locator("code", { hasText: "code" })).toBeVisible();
        await expect(tile.getByRole("link", { name: "BabaCom" })).toHaveAttribute("href", "https://example.org/");
        await expect(tile.getByRole("listitem")).toHaveText(["one", "two"]);
        await expect(tile).toHaveAttribute("data-event-id", /^\$/);

        // What Bob gets from the server: the raw Markdown as the plain body, and the HTML for formatting clients.
        const eventId = (await tile.getAttribute("data-event-id"))!;
        const content = await bot.evaluate(
            async (cli, { roomId, eventId }) => (await cli.fetchRoomEvent(roomId, eventId)).content!,
            { roomId, eventId },
        );
        expect(content.body).toBe(markdown);
        expect(content.format).toBe("org.matrix.custom.html");
        expect(content.formatted_body).toContain("<strong>bold</strong>");
        expect(content.formatted_body).toContain("<em>italic</em>");
        expect(content.formatted_body).toContain("<code>code</code>");
        expect(content.formatted_body).toContain('<a href="https://example.org/">BabaCom</a>');
        expect(content.formatted_body).toContain("<li>one</li>");
    });

    test("edits your own message, and Bob gets the edit", async ({ page, app, bot }) => {
        await app.viewRoomById(roomId);
        await sendInComposer(app, "See you at eigth");
        const tile = tileWith(page, "See you at eigth");
        await expect(tile).toHaveAttribute("data-event-id", /^\$/);
        const eventId = (await tile.getAttribute("data-event-id"))!;

        await (await actionBar(page, tile)).getByRole("button", { name: "Edit", exact: true }).click();
        const editComposer = page.getByRole("textbox", { name: "Edit message" });
        await editComposer.fill("See you at eight");
        await editComposer.press("Enter");

        const edited = tileWith(page, "See you at eight");
        await expect(edited).toBeVisible();
        await expect(edited.getByRole("button", { name: /Edited at .*? Click to view edits\./ })).toBeVisible();
        await expect(page.getByText("See you at eigth")).toHaveCount(0);
        // Still one message, not two.
        await expect(messageTiles(page).filter({ hasText: "See you at" })).toHaveCount(1);

        // Bob sees a replacement that belongs to the original message and was sent by Alice.
        const alice = await app.client.evaluate((cli) => cli.getSafeUserId());
        await expect
            .poll(async () => {
                return bot.evaluate(
                    async (cli, { roomId, eventId }) => {
                        const { events } = await cli.relations(roomId, eventId, "m.replace", "m.room.message");
                        return events.map((event) => [event.getSender(), event.getContent()["m.new_content"]?.body]);
                    },
                    { roomId, eventId },
                );
            })
            .toEqual([[alice, "See you at eight"]]);
    });

    test("deletes your own message for everyone", async ({ page, app, bot, homeserver, request }) => {
        await app.viewRoomById(roomId);
        await sendInComposer(app, "Wrong room, sorry");
        const tile = tileWith(page, "Wrong room, sorry");
        await expect(tile).toHaveAttribute("data-event-id", /^\$/);
        const eventId = (await tile.getAttribute("data-event-id"))!;

        await removeMessage(page, tile);

        await expect(page.getByText(REMOVED)).toBeVisible();
        await expect(page.getByText("Wrong room, sorry")).toHaveCount(0);

        // Bob gets the event without its text, and it carries the redaction.
        await expect
            .poll(() =>
                bot.evaluate(
                    async (cli, { roomId, eventId }) => {
                        const event = await cli.fetchRoomEvent(roomId, eventId);
                        return { body: event.content?.body ?? null, redacted: !!event.unsigned?.redacted_because };
                    },
                    { roomId, eventId },
                ),
            )
            .toEqual({ body: null, redacted: true });
        const bobMessages = await serverMessages(request, homeserver, await tokenOf(bot), roomId);
        expect(bobMessages.map((m) => m.body)).not.toContain("Wrong room, sorry");
    });

    test("lets the admin delete another member's message, but not the other way round", async ({ page, app, bot }) => {
        await app.viewRoomById(roomId);
        const aliceMessage = await app.client.sendMessage(roomId, { msgtype: "m.text", body: "House rules apply" });
        const bobMessage = await bot.sendMessage(roomId, "Buy cheap gold here");
        await expect(tileWith(page, "House rules apply")).toBeVisible();
        const tile = tileWith(page, "Buy cheap gold here");
        await expect(tile).toBeVisible();

        // Bob is an ordinary member: the server refuses him Alice's message.
        const refusal = await bot.evaluate(
            async (cli, { roomId, eventId }) => {
                try {
                    await cli.redactEvent(roomId, eventId);
                    return "redacted";
                } catch (e) {
                    return (e as { errcode?: string }).errcode ?? String(e);
                }
            },
            { roomId, eventId: aliceMessage.event_id },
        );
        expect(refusal).toBe("M_FORBIDDEN");
        await expect(tileWith(page, "House rules apply")).toBeVisible();

        // Alice is the admin: she can remove Bob's.
        await removeMessage(page, tile);
        await expect(page.getByText(REMOVED)).toBeVisible();
        await expect(page.getByText("Buy cheap gold here")).toHaveCount(0);
        await expect
            .poll(() =>
                bot.evaluate(
                    async (cli, { roomId, eventId }) => {
                        const event = await cli.fetchRoomEvent(roomId, eventId);
                        return { body: event.content?.body ?? null, redacted: !!event.unsigned?.redacted_because };
                    },
                    { roomId, eventId: bobMessage.event_id },
                ),
            )
            .toEqual({ body: null, redacted: true });
        // Alice's own message is untouched.
        await expect(tileWith(page, "House rules apply")).toBeVisible();
    });

    test("replies to Bob's message and Bob receives the reply to that message", async ({ page, app, bot }) => {
        await app.viewRoomById(roomId);
        const question = await bot.sendMessage(roomId, "Who is bringing snacks?");
        const tile = tileWith(page, "Who is bringing snacks?");
        await expect(tile).toBeVisible();

        await (await actionBar(page, tile)).getByRole("button", { name: "Reply", exact: true }).click();
        await sendInComposer(app, "I am");

        const reply = tileWith(page, "I am");
        await expect(reply.getByTestId("reply-tile-body").getByText("Who is bringing snacks?")).toBeVisible();
        await expect(reply).toHaveAttribute("data-event-id", /^\$/);
        const replyId = (await reply.getAttribute("data-event-id"))!;
        const content = await bot.evaluate(
            async (cli, { roomId, replyId }) => (await cli.fetchRoomEvent(roomId, replyId)).content!,
            { roomId, replyId },
        );
        expect(content["m.relates_to"]).toEqual({ "m.in_reply_to": { event_id: question.event_id } });
        expect(content.body).toContain("I am");
    });

    test("tells a member who was mentioned, before they open the room", async ({ page, app, bot }) => {
        const alice = await app.client.evaluate((cli) => cli.getSafeUserId());
        const lobbyId = await app.client.createRoom({ name: "Lobby" });
        await app.viewRoomById(lobbyId);

        await bot.sendMessage(roomId, "just chatting");
        await bot.sendMessage(roomId, {
            "msgtype": "m.text",
            "body": "Alice ready?",
            "format": "org.matrix.custom.html",
            "formatted_body": `<a href="https://matrix.to/#/${alice}">Alice</a> ready?`,
            "m.mentions": { user_ids: [alice] },
        });

        await expect(
            page.getByRole("option", { name: new RegExp(`${ROOM_NAME} with [0-9]+ unread mentions?`) }),
        ).toBeVisible();

        await app.viewRoomById(roomId);
        const tile = tileWith(page, "ready?");
        await expect(tile).toBeVisible();
        // The mention shows as a pill that names Alice and links to her Matrix ID.
        await expect(tile.getByRole("link", { name: "Alice" })).toHaveAttribute("href", new RegExp(alice));
    });

    test("loses and doubles no message Bob sent while Alice was cut off", async ({
        page,
        app,
        bot,
        homeserver,
        request,
        context,
    }) => {
        test.slow();
        await app.viewRoomById(roomId);
        const botToken = await tokenOf(bot);
        const aliceToken = await app.client.evaluate((cli) => cli.getAccessToken()!);

        await sendInComposer(app, "before 1");
        await expect(tileWith(page, "before 1").getByRole("status")).toHaveAccessibleName("Your message was sent");

        await goOffline(app, context);
        // Bob keeps talking, outside Alice's browser.
        const whileOffline = ["offline 1", "offline 2", "offline 3", "offline 4", "offline 5"];
        for (const body of whileOffline) await sendOutsideBrowser(request, homeserver, botToken, roomId, body);
        // Really cut off: nothing of it got through yet.
        await expect(tileWith(page, "offline 1")).toHaveCount(0);

        await context.setOffline(false);

        // Everything arrives, once each.
        for (const body of whileOffline) await expect(tileWith(page, body)).toHaveCount(1, { timeout: 60_000 });

        // What the app shows is exactly what the server keeps, in the same order.
        const expected = await serverMessages(request, homeserver, aliceToken, roomId);
        expect(expected.map((m) => m.body)).toEqual(["before 1", ...whileOffline]);
        const shown = await messageTiles(page).evaluateAll((tiles) =>
            tiles.map((t) => t.getAttribute("data-event-id")),
        );
        expect(shown).toEqual(expected.map((m) => m.eventId));
    });

    test("does not drop or double what Alice typed while cut off, once she retries", async ({
        page,
        app,
        bot,
        homeserver,
        request,
        context,
    }) => {
        test.slow();
        await app.viewRoomById(roomId);
        const aliceToken = await app.client.evaluate((cli) => cli.getAccessToken()!);

        await goOffline(app, context);
        await sendInComposer(app, "typed offline");

        // The app does not hide the failure: the message and a way to send it again stay in front of Alice.
        const banner = page.getByRole("region", { name: "Room status bar" });
        await expect(tileWith(page, "typed offline")).toHaveCount(1);
        await expect(banner).toBeVisible();
        expect((await serverMessages(request, homeserver, aliceToken, roomId)).map((m) => m.body)).toEqual([]);

        await context.setOffline(false);
        await expect.poll(() => app.client.evaluate((cli) => cli.getSyncState()), { timeout: 60_000 }).toBe("SYNCING");
        await banner.getByRole("button", { name: "Retry all" }).click();

        await expect(tileWith(page, "typed offline").getByRole("status")).toHaveAccessibleName(
            "Your message was sent",
            { timeout: 30_000 },
        );
        await expect(tileWith(page, "typed offline")).toHaveCount(1);
        await expect(banner).not.toBeVisible();
        // The server has it once, and Bob sees it once.
        expect((await serverMessages(request, homeserver, aliceToken, roomId)).map((m) => m.body)).toEqual([
            "typed offline",
        ]);
        expect((await serverMessages(request, homeserver, await tokenOf(bot), roomId)).map((m) => m.body)).toEqual([
            "typed offline",
        ]);
    });

    test("puts the read marker before the first unread message and jumps to it", async ({ page, app, bot }) => {
        const lobbyId = await app.client.createRoom({ name: "Lobby" });
        await app.viewRoomById(roomId);

        // Alice reads these two.
        await bot.sendMessage(roomId, "read 1");
        const lastRead = await bot.sendMessage(roomId, "read 2");
        await expect(tileWith(page, "read 2")).toBeVisible();
        // Element only sends a read receipt while the user is active: move the mouse, then wait for it, or "read 2" would
        // count as unread too.
        await page.mouse.move(600, 400);
        await expect
            .poll(
                () =>
                    app.client.evaluate(
                        (cli, roomId) => cli.getRoom(roomId)?.getEventReadUpTo(cli.getSafeUserId()),
                        roomId,
                    ),
                { timeout: 20_000 },
            )
            .toBe(lastRead.event_id);
        await app.viewRoomById(lobbyId);

        // Bob writes enough while Alice is away that the first unread message is out of sight when she comes back.
        const unread = 30;
        let firstUnread: string | undefined;
        for (let i = 1; i <= unread; i++) {
            const { event_id } = await bot.sendMessage(roomId, `unread ${i}`);
            firstUnread ??= event_id;
        }
        await expect(
            page.getByRole("option", { name: new RegExp(`${ROOM_NAME} with ${unread} unread messages`) }),
        ).toBeVisible();

        await app.viewRoomById(roomId);

        // The marker is a line without an accessible name, so it is found by its class. It sits right after the last
        // read message and right before the first unread one.
        const marker = page.locator(".mx_MessagePanel_myReadMarker");
        await expect(marker).toHaveAttribute("data-scroll-tokens", lastRead.event_id);
        await expect(marker.locator("xpath=preceding-sibling::*[1]")).toHaveAttribute(
            "data-event-id",
            lastRead.event_id,
        );
        await expect(marker.locator("xpath=following-sibling::*[1]")).toHaveAttribute("data-event-id", firstUnread!);

        const jump = page.getByRole("button", { name: "Jump to first unread message." });
        await expect(jump).toBeVisible();
        await expect(tileWith(page, "unread 1").first()).not.toBeInViewport();
        await jump.click();

        const first = messageTiles(page).filter({ hasText: /^.*unread 1$/ });
        await expect(first.or(tileWith(page, "unread 1").first()).first()).toBeInViewport();
        await expect(tileWith(page, `unread ${unread}`)).not.toBeInViewport();
        await expect(jump).not.toBeVisible();
    });
});
