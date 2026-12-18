/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { describe, it, expect } from "vitest";
import { type MatrixClient, type Room, KnownMembership } from "matrix-js-sdk/src/matrix";

import { getHomeConversations } from "./homeConversations";

interface RoomOptions {
    membership?: string;
    inviter?: string;
    isSpace?: boolean;
    lastActive?: number;
}

function room(
    roomId: string,
    { membership = KnownMembership.Join, inviter, isSpace = false, lastActive = 1 }: RoomOptions = {},
): Room {
    return {
        roomId,
        isSpaceRoom: () => isSpace,
        getMyMembership: () => membership,
        getDMInviter: () => inviter,
        getLastActiveTimestamp: () => lastActive,
    } as unknown as Room;
}

function setup(rooms: Room[]): [MatrixClient, { getHomeRoomIds: () => Set<string> }] {
    const byId = new Map(rooms.map((r) => [r.roomId, r]));
    const client = { getRoom: (roomId: string) => byId.get(roomId) ?? null } as unknown as MatrixClient;
    return [client, { getHomeRoomIds: () => new Set([...byId.keys(), "!unknown"]) }];
}

describe("getHomeConversations", () => {
    it("lists invitations first and then the most recently active conversations", () => {
        const [client, home] = setup([
            room("!quiet", { lastActive: 1 }),
            room("!busy", { lastActive: 9 }),
            room("!group-invite", { membership: KnownMembership.Invite, lastActive: 0 }),
        ]);

        expect(getHomeConversations(client, home).map((r) => r.roomId)).toEqual(["!group-invite", "!busy", "!quiet"]);
    });

    it("leaves out spaces, rooms the person left and invites to a direct message", () => {
        const [client, home] = setup([
            room("!kept"),
            room("!space", { isSpace: true }),
            room("!left", { membership: KnownMembership.Leave }),
            room("!friend-request", { membership: KnownMembership.Invite, inviter: "@ann:example.org" }),
        ]);

        expect(getHomeConversations(client, home).map((r) => r.roomId)).toEqual(["!kept"]);
    });
});
