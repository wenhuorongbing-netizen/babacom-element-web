/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { type NotificationState } from "../../stores/notifications/NotificationState";

/** What a room shows beside its name in a BabaCom sidebar. */
export type RoomBadge = { kind: "count"; count: number } | { kind: "dot" } | { kind: "none" };

/** The parts of a room's notification state the rule reads. */
type BadgeInput = Pick<NotificationState, "isUnread" | "muted" | "count"> & {
    isMention: boolean;
    isNotification: boolean;
};

/**
 * Discord's rule, used by every sidebar: a red number counts only mentions and, in a direct message, every unread
 * message; any other unread is a small dot; a muted room shows nothing unless someone mentioned you.
 */
export function roomBadge(state: BadgeInput, isDirectMessage: boolean): RoomBadge {
    const counted = state.isMention || (isDirectMessage && state.isNotification && !state.muted);
    if (counted && state.count > 0) return { kind: "count", count: state.count };
    if (state.muted && !state.isMention) return { kind: "none" };
    return state.isUnread || counted ? { kind: "dot" } : { kind: "none" };
}

/** The sidebar fields a badge turns into: `unread` makes the name bold, `mentions` is the red number. */
export function badgeFields(badge: RoomBadge): { unread: boolean; mentions: number } {
    return { unread: badge.kind !== "none", mentions: badge.kind === "count" ? badge.count : 0 };
}
