/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { test, expect } from "../../element-web-test";
import { Bot } from "../../pages/bot";

/**
 * On a BabaCom deployment home is Discord's: direct messages in the sidebar and a friends page, where friend requests
 * are sent by Matrix ID and answered.
 */
test.use({
    displayName: "Alice",
    config: { babacom: { servers: true } },
});

test.describe("BabaCom home", () => {
    test("sends a friend request, sees it accepted, and accepts one back", async ({ page, homeserver, app, user }) => {
        test.setTimeout(120_000);
        const bob = new Bot(page, homeserver, { displayName: "Bob", autoAcceptInvites: false });
        await bob.prepareClient();
        const bobId = bob.credentials!.userId;

        const friends = page.getByRole("region", { name: "Friends" });
        await expect(friends.getByRole("heading", { level: 1, name: "Friends" })).toBeVisible();
        const sidebar = page.getByRole("navigation", { name: "Direct messages and friends" });
        await expect(sidebar.getByRole("button", { name: "Friends" })).toHaveAttribute("aria-current", "page");
        await expect(sidebar).toContainText(user.userId);

        // Send a request by Matrix ID
        await friends.getByRole("tab", { name: "Add friend" }).click();
        await friends.getByRole("textbox", { name: "Matrix ID" }).fill(bobId);
        await friends.getByRole("button", { name: "Send friend request" }).click();
        await expect(friends.getByText(`Friend request sent to ${bobId}.`)).toBeVisible();

        await friends.getByRole("tab", { name: "Pending" }).click();
        await expect(friends.getByText("Outgoing friend request")).toBeVisible();
        await expect(friends.getByRole("button", { name: "Cancel request to Bob" })).toBeVisible();

        // Bob accepts: he becomes a friend and the direct message shows his Matrix ID in the sidebar
        const roomId = await app.client.evaluate(
            (cli, userId) =>
                cli.getRooms().find((room) => room.getMember(userId)?.membership === "invite")?.roomId ?? null,
            bobId,
        );
        expect(roomId).not.toBeNull();
        await bob.joinRoom(roomId!);
        await friends.getByRole("tab", { name: "All" }).click();
        await expect(friends.getByRole("button", { name: "Message Bob" })).toBeVisible();
        await expect(friends).toContainText(bobId);
        await expect(sidebar.getByRole("button", { name: `Bob, ${bobId}` })).toBeVisible();

        // Opening it leaves the friends page
        await friends.getByRole("button", { name: "Message Bob" }).click();
        await expect(sidebar.getByRole("button", { name: "Friends" })).not.toHaveAttribute("aria-current", "page");
        await sidebar.getByRole("button", { name: "Friends" }).click();
        await expect(friends).toBeVisible();

        // A request from someone else arrives and is accepted
        const carol = new Bot(page, homeserver, { displayName: "Carol" });
        await carol.prepareClient();
        await carol.createRoom({ is_direct: true, invite: [user.userId] });
        await expect(sidebar.getByLabel("1 friend request")).toBeVisible();
        await friends.getByRole("tab", { name: "Pending, 1 friend request" }).click();
        await expect(friends.getByText("Incoming friend request")).toBeVisible();
        await friends.getByRole("button", { name: "Accept Carol" }).click();
        await friends.getByRole("tab", { name: "All" }).click();
        await expect(friends.getByRole("button", { name: "Message Carol" })).toBeVisible();
        await expect(sidebar.getByLabel("1 friend request")).toHaveCount(0);
    });
});
