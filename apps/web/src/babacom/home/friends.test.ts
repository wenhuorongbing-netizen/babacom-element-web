/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { describe, it, expect } from "vitest";
import { type MatrixClient, type Room, KnownMembership } from "matrix-js-sdk/src/matrix";

import { getFriends, isDirectMessageInvite, toHomePresence } from "./friends";

const ME = "@me:example.org";

interface RoomOptions {
    membership?: string;
    inviter?: string;
    /** The other person's membership, by user ID. */
    members?: Record<string, string>;
    lastActive?: number;
}

function room(
    roomId: string,
    { membership = KnownMembership.Join, inviter, members = {}, lastActive = 1 }: RoomOptions = {},
): Room {
    return {
        roomId,
        getMyMembership: () => membership,
        getDMInviter: () => inviter,
        getMember: (userId: string) => (members[userId] ? { membership: members[userId] } : null),
        getLastActiveTimestamp: () => lastActive,
    } as unknown as Room;
}

function client(rooms: Room[], ignored: string[] = []): MatrixClient {
    return {
        getSafeUserId: () => ME,
        getRooms: () => rooms,
        getIgnoredUsers: () => ignored,
    } as unknown as MatrixClient;
}

const dms = (map: Record<string, string>) => ({ getUserIdForRoomId: (roomId: string) => map[roomId] });

describe("getFriends", () => {
    it("treats a direct message both people joined as a friend and one the other was invited to as a request", () => {
        const rooms = [
            room("!friend", { members: { "@ann:example.org": KnownMembership.Join } }),
            room("!sent", { members: { "@bob:example.org": KnownMembership.Invite } }),
            room("!got", { membership: KnownMembership.Invite, inviter: "@cat:example.org" }),
            room("!left", { members: { "@dan:example.org": KnownMembership.Leave } }),
            room("!group"),
        ];
        const lookup = dms({
            "!friend": "@ann:example.org",
            "!sent": "@bob:example.org",
            "!left": "@dan:example.org",
        });

        expect(getFriends(client(rooms), lookup)).toEqual([
            { userId: "@ann:example.org", roomId: "!friend", kind: "friend" },
            { userId: "@bob:example.org", roomId: "!sent", kind: "outgoing" },
            { userId: "@cat:example.org", roomId: "!got", kind: "incoming" },
        ]);
    });

    it("keeps one entry per person, preferring the friendship and then the most recent room", () => {
        const rooms = [
            room("!old", { members: { "@ann:example.org": KnownMembership.Join }, lastActive: 1 }),
            room("!new", { members: { "@ann:example.org": KnownMembership.Join }, lastActive: 5 }),
            room("!request", { membership: KnownMembership.Invite, inviter: "@ann:example.org", lastActive: 9 }),
        ];
        const lookup = dms({ "!old": "@ann:example.org", "!new": "@ann:example.org" });

        expect(getFriends(client(rooms), lookup)).toEqual([
            { userId: "@ann:example.org", roomId: "!new", kind: "friend" },
        ]);
    });

    it("leaves out blocked people and invites to rooms that are not direct messages", () => {
        const rooms = [
            room("!friend", { members: { "@ann:example.org": KnownMembership.Join } }),
            room("!room-invite", { membership: KnownMembership.Invite }),
        ];

        expect(getFriends(client(rooms, ["@ann:example.org"]), dms({ "!friend": "@ann:example.org" }))).toEqual([]);
    });
});

describe("isDirectMessageInvite", () => {
    it("is true only for an invite marked as a direct message", () => {
        expect(isDirectMessageInvite(room("!a", { membership: KnownMembership.Invite, inviter: "@x:y" }))).toBe(true);
        expect(isDirectMessageInvite(room("!b", { membership: KnownMembership.Invite }))).toBe(false);
        expect(isDirectMessageInvite(room("!c", { inviter: "@x:y" }))).toBe(false);
    });
});

describe("toHomePresence", () => {
    it("shows Matrix's unavailable as idle and anything unknown as offline", () => {
        expect(toHomePresence("online")).toBe("online");
        expect(toHomePresence("unavailable")).toBe("idle");
        expect(toHomePresence("offline")).toBe("offline");
        expect(toHomePresence(undefined)).toBe("offline");
    });
});
