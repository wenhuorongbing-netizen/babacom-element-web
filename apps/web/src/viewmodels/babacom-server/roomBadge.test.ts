/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { describe, it, expect } from "vitest";

import { badgeFields, roomBadge } from "./roomBadge";

const quiet = { isUnread: false, isMention: false, isNotification: false, muted: false, count: 0 };

describe("roomBadge", () => {
    it("shows nothing for a room with nothing new", () => {
        expect(roomBadge(quiet, false)).toEqual({ kind: "none" });
        expect(roomBadge(quiet, true)).toEqual({ kind: "none" });
    });

    it("counts mentions in a channel", () => {
        expect(roomBadge({ ...quiet, isUnread: true, isMention: true, count: 2 }, false)).toEqual({
            kind: "count",
            count: 2,
        });
    });

    it("shows a dot, not a number, for plain unread messages in a channel", () => {
        expect(roomBadge({ ...quiet, isUnread: true, isNotification: true, count: 5 }, false)).toEqual({
            kind: "dot",
        });
        expect(roomBadge({ ...quiet, isUnread: true }, false)).toEqual({ kind: "dot" });
    });

    it("counts every unread message in a direct message", () => {
        expect(roomBadge({ ...quiet, isUnread: true, isNotification: true, count: 3 }, true)).toEqual({
            kind: "count",
            count: 3,
        });
    });

    it("counts only the mentions of a room that has both mentions and plain unread messages", () => {
        // The notification state reports the highest level and its count, which is the mention count
        expect(roomBadge({ ...quiet, isUnread: true, isMention: true, count: 1 }, false)).toEqual({
            kind: "count",
            count: 1,
        });
    });

    it("shows a muted room as nothing unless someone mentioned you", () => {
        expect(roomBadge({ ...quiet, isUnread: true, isNotification: true, muted: true, count: 4 }, true)).toEqual({
            kind: "none",
        });
        expect(roomBadge({ ...quiet, isUnread: true, muted: true }, false)).toEqual({ kind: "none" });
        expect(roomBadge({ ...quiet, isUnread: true, isMention: true, muted: true, count: 1 }, false)).toEqual({
            kind: "count",
            count: 1,
        });
    });

    it("falls back to a dot when a mention has no count", () => {
        expect(roomBadge({ ...quiet, isUnread: true, isMention: true }, false)).toEqual({ kind: "dot" });
    });

    it("turns a badge into the sidebar fields", () => {
        expect(badgeFields({ kind: "count", count: 2 })).toEqual({ unread: true, mentions: 2 });
        expect(badgeFields({ kind: "dot" })).toEqual({ unread: true, mentions: 0 });
        expect(badgeFields({ kind: "none" })).toEqual({ unread: false, mentions: 0 });
    });
});
