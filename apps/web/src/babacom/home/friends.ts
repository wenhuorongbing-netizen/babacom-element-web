/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { type HomePresence } from "@element-hq/web-shared-components";
import { type MatrixClient, type Room, KnownMembership } from "matrix-js-sdk/src/matrix";

/** Finds the other person of a direct message, as Element's DM map knows it. */
export interface DirectMessageLookup {
    getUserIdForRoomId: (roomId: string) => string | undefined;
}

/**
 * A friendship as BabaCom models it on Matrix. A friend is someone who shares a direct message with the person.
 * A request is a direct message one side has been invited to and not yet joined.
 */
export interface FriendEntry {
    userId: string;
    /** The direct message, or the invite to one. */
    roomId: string;
    kind: "friend" | "incoming" | "outgoing";
}

// When there are several direct messages with one person, the closest relationship wins
const RANK: Record<FriendEntry["kind"], number> = { friend: 3, incoming: 2, outgoing: 1 };

/** Turns Matrix presence into what the home screen shows: "unavailable" is Discord's idle. */
export function toHomePresence(presence: string | undefined): HomePresence {
    if (presence === "online") return "online";
    if (presence === "unavailable") return "idle";
    return "offline";
}

/** Whether a room is an invite to a direct message, which the friends page shows as a request. */
export function isDirectMessageInvite(room: Room): boolean {
    return room.getMyMembership() === KnownMembership.Invite && room.getDMInviter() !== undefined;
}

/**
 * Everyone the person is friends with or has a request with, one entry per person. Blocked (ignored) people are left
 * out: the friends page lists them on their own tab.
 */
export function getFriends(client: MatrixClient, directMessages: DirectMessageLookup): FriendEntry[] {
    const me = client.getSafeUserId();
    const ignored = new Set(client.getIgnoredUsers());
    const best = new Map<string, { entry: FriendEntry; lastActive: number }>();

    for (const room of client.getRooms()) {
        const entry = friendEntry(room, me, directMessages);
        if (!entry || ignored.has(entry.userId)) continue;
        const lastActive = room.getLastActiveTimestamp();
        const current = best.get(entry.userId);
        const better =
            !current ||
            RANK[entry.kind] > RANK[current.entry.kind] ||
            (RANK[entry.kind] === RANK[current.entry.kind] && lastActive > current.lastActive);
        if (better) best.set(entry.userId, { entry, lastActive });
    }
    return [...best.values()].map(({ entry }) => entry);
}

function friendEntry(room: Room, me: string, directMessages: DirectMessageLookup): FriendEntry | null {
    const membership = room.getMyMembership();
    if (membership === KnownMembership.Invite) {
        const inviter = room.getDMInviter();
        return inviter && inviter !== me ? { userId: inviter, roomId: room.roomId, kind: "incoming" } : null;
    }
    if (membership !== KnownMembership.Join) return null;

    const other = directMessages.getUserIdForRoomId(room.roomId);
    if (!other || other === me) return null;
    switch (room.getMember(other)?.membership) {
        case KnownMembership.Join:
            return { userId: other, roomId: room.roomId, kind: "friend" };
        case KnownMembership.Invite:
            return { userId: other, roomId: room.roomId, kind: "outgoing" };
        default:
            return null;
    }
}
