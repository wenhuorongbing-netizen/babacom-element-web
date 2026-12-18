/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { type MatrixClient, type Room, KnownMembership } from "matrix-js-sdk/src/matrix";

import { isDirectMessageInvite } from "./friends";

/** The rooms Element counts as home: direct messages and rooms outside every space. */
export interface HomeRoomLookup {
    getHomeRoomIds: () => Set<string>;
}

/**
 * The conversations of the home sidebar, as on Discord: direct messages and group chats outside any server,
 * invitations first and then the most recently active. Invites to a direct message are left to the friends page,
 * where they are friend requests.
 */
export function getHomeConversations(client: MatrixClient, home: HomeRoomLookup): Room[] {
    const rooms: Room[] = [];
    for (const roomId of home.getHomeRoomIds()) {
        const room = client.getRoom(roomId);
        if (!room || room.isSpaceRoom()) continue;
        const membership = room.getMyMembership();
        if (
            membership === KnownMembership.Join ||
            (membership === KnownMembership.Invite && !isDirectMessageInvite(room))
        ) {
            rooms.push(room);
        }
    }
    const invited = (room: Room): number => (room.getMyMembership() === KnownMembership.Invite ? 1 : 0);
    return rooms.sort((a, b) => invited(b) - invited(a) || b.getLastActiveTimestamp() - a.getLastActiveTimestamp());
}
