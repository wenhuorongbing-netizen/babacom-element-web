/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import { type APIRequestContext, type Page } from "@playwright/test";

import { test, expect } from "../../element-web-test";
import { Bot } from "../../pages/bot";
import { type HomeserverInstance } from "../../plugins/homeserver";

/**
 * BabaCom M09 AC1: a member is identified by their Matrix ID, never by their display name.
 *
 * Two members are both called "Ming". Only one of them is a moderator. The test checks that the app tells them
 * apart, that the server grants rights by Matrix ID, and that a mention points at the member who was picked.
 */

/** The room creator's display name; the room creator is the admin. */
const ADMIN_NAME = "Alice";

interface Member {
    bot: Bot;
    userId: string;
    accessToken: string;
}

async function createMember(
    page: Page,
    homeserver: HomeserverInstance,
    userIdPrefix: string,
    displayName = "Ming",
): Promise<Member> {
    const bot = new Bot(page, homeserver, { displayName, userIdPrefix });
    const client = await bot.prepareClient();
    const { userId, accessToken } = await client.evaluate((cli) => ({
        userId: cli.getSafeUserId(),
        accessToken: cli.getAccessToken()!,
    }));
    return { bot, userId, accessToken };
}

/** Renames the room as `member`, straight through the client-server API, and returns the HTTP status. */
async function renameRoomAs(
    request: APIRequestContext,
    homeserver: HomeserverInstance,
    member: Member,
    roomId: string,
    name: string,
): Promise<number> {
    const response = await request.put(
        `${homeserver.baseUrl}/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/state/m.room.name`,
        { headers: { Authorization: `Bearer ${member.accessToken}` }, data: { name } },
    );
    if (response.status() === 403) expect((await response.json()).errcode).toBe("M_FORBIDDEN");
    return response.status();
}

/** The sender shown on the tile that holds `text`. */
function senderOf(page: Page, text: string) {
    const tile = page.locator(".mx_EventTile", { hasText: text });
    return {
        name: tile.locator(".mx_DisambiguatedProfile_displayName"),
        userId: tile.locator(".mx_DisambiguatedProfile_mxid"),
    };
}

test.describe("BabaCom stable identity", () => {
    test.use({ displayName: ADMIN_NAME });

    let moderator: Member;
    let member: Member;
    let roomId: string;

    // `user` signs Alice in first: the bots' clients are built inside the loaded app.
    test.beforeEach(async ({ page, app, homeserver, user: _user }) => {
        moderator = await createMember(page, homeserver, "ming_mod_");
        member = await createMember(page, homeserver, "ming_");

        roomId = await app.client.createRoom({ name: "Game night", invite: [moderator.userId, member.userId] });
        await moderator.bot.awaitRoomMembership(roomId);
        await member.bot.awaitRoomMembership(roomId);
        await app.client.setPowerLevel(roomId, moderator.userId, 50);
    });

    test("tells members with the same name apart, and grants rights by Matrix ID", async ({
        page,
        app,
        homeserver,
        request,
    }) => {
        await moderator.bot.sendMessage(roomId, "from the moderator");
        await member.bot.sendMessage(roomId, "from the member");
        await page.goto(`/#/room/${roomId}`);

        // Both are shown as "Ming", each with their own Matrix ID beside the name.
        for (const [text, who] of [
            ["from the moderator", moderator],
            ["from the member", member],
        ] as const) {
            await expect(senderOf(page, text).name).toHaveText("Ming");
            await expect(senderOf(page, text).userId).toHaveText(who.userId);
        }

        // Renaming the room needs a moderator. The server goes by Matrix ID, so the other "Ming" is refused.
        expect(await renameRoomAs(request, homeserver, member, roomId, "Taken over")).toBe(403);
        expect(await renameRoomAs(request, homeserver, moderator, roomId, "Game night 2")).toBe(200);

        // Taking the admin's name gives the member none of the admin's rights, and the app still shows who it is.
        await member.bot.setDisplayName(ADMIN_NAME);
        // The server copies the new name into the room after a moment; send once Alice's app has it.
        await expect
            .poll(() =>
                page.evaluate(
                    ({ roomId, userId }) =>
                        window.mxMatrixClientPeg.get()!.getRoom(roomId)!.getMember(userId)!.rawDisplayName,
                    { roomId, userId: member.userId },
                ),
            )
            .toBe(ADMIN_NAME);
        await member.bot.sendMessage(roomId, "now called Alice");
        await expect(senderOf(page, "now called Alice").name).toHaveText(ADMIN_NAME);
        await expect(senderOf(page, "now called Alice").userId).toHaveText(member.userId);
        expect(await renameRoomAs(request, homeserver, member, roomId, "Taken over")).toBe(403);

        const powerLevels = await page.evaluate(
            (roomId) =>
                window.mxMatrixClientPeg
                    .get()!
                    .getRoom(roomId)!
                    .currentState.getStateEvents("m.room.power_levels", "")!
                    .getContent().users,
            roomId,
        );
        // The room creator is not listed: newer room versions give creators full rights without an entry.
        expect(powerLevels).toEqual({ [moderator.userId]: 50 });
        await expect(app.page.getByRole("heading", { name: "Game night 2", level: 1 })).toBeVisible();
    });

    test("a mention points at the Matrix ID that was picked", async ({ page }) => {
        await page.goto(`/#/room/${roomId}`);
        const composer = page.getByRole("textbox", { name: /^Send an? .*message…$/ });
        await composer.click();
        await composer.pressSequentially("@Ming");

        // Both "Ming"s are offered, each named with their Matrix ID. Pick the one who is not the moderator.
        await expect(page.getByRole("option", { name: `Ming (${moderator.userId})` })).toBeVisible();
        await page.getByRole("option", { name: `Ming (${member.userId})` }).click();
        await composer.pressSequentially(" ready?");
        await composer.press("Enter");

        const tile = page.locator(".mx_EventTile", { hasText: "ready?" });
        await expect(tile).toHaveAttribute("data-event-id", /^\$/, { timeout: 15_000 });
        const eventId = (await tile.getAttribute("data-event-id"))!;
        // Read the event as the server stored it.
        const content = await page.evaluate(
            async ({ roomId, eventId }) =>
                (await window.mxMatrixClientPeg.get()!.fetchRoomEvent(roomId, eventId)).content!,
            { roomId, eventId },
        );
        expect(content["m.mentions"]).toEqual({ user_ids: [member.userId] });
        expect(content.formatted_body).toContain(`https://matrix.to/#/${member.userId}`);
        expect(content.formatted_body).not.toContain(moderator.userId);
    });

    test("the timeline shows the Matrix ID beside a name that no one else uses", async ({ page, app, homeserver }) => {
        const quincy = await createMember(page, homeserver, "quincy_", "Quincy");
        await app.client.inviteUser(roomId, quincy.userId);
        await quincy.bot.awaitRoomMembership(roomId);
        await quincy.bot.sendMessage(roomId, "from a unique name");
        await page.goto(`/#/room/${roomId}`);

        // The sender line reads "Quincy" followed by the Matrix ID, although no one else is called Quincy.
        await expect(page.getByRole("button", { name: `Quincy${quincy.userId}` })).toBeVisible();
    });

    test("the member list shows every member's Matrix ID, whether or not their name is shared", async ({
        page,
        app,
        user,
    }) => {
        await page.goto(`/#/room/${roomId}`);
        const memberList = await app.toggleMemberlistPanel();

        // Both "Ming"s are told apart by their Matrix ID, and so is Alice, whose name is unique.
        for (const [name, userId] of [
            ["Ming", moderator.userId],
            ["Ming", member.userId],
            [ADMIN_NAME, user.userId],
        ]) {
            const tile = memberList.getByRole("option", { name: `${name} (${userId})` });
            await expect(tile.locator(".mx_DisambiguatedProfile_mxid")).toHaveText(userId);
        }

        // The ID is cut off with an ellipsis rather than overflowing the narrow panel.
        const mxid = memberList.locator(".mx_DisambiguatedProfile_mxid").first();
        await expect(mxid).toHaveCSS("text-overflow", "ellipsis");
        await expect(mxid).toHaveCSS("overflow", "hidden");
        const panel = (await memberList.boundingBox())!;
        const box = (await mxid.boundingBox())!;
        expect(box.x + box.width).toBeLessThanOrEqual(panel.x + panel.width);
    });
});
