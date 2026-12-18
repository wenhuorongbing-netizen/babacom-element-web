/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

// @vitest-environment happy-dom

import { describe, expect, it } from "vitest";

import { groupServerMembers } from "./groupServerMembers";
import { SEPARATOR, type MemberWithSeparator } from "../../components/viewmodels/memberlist/MemberListViewModel";

function m(userId: string, presenceState?: string, isInvite = false): MemberWithSeparator {
    return { member: { userId, presenceState, isInvite } } as unknown as MemberWithSeparator;
}

const ids = (items: MemberWithSeparator[]): string[] =>
    items.map((i) => (i === SEPARATOR ? "sep" : "section" in i ? `${i.section}:${i.count}` : i.member!.userId));

describe("groupServerMembers", () => {
    it("puts online and idle members first, then offline, with counts", () => {
        const items = [m("a", "offline"), m("b", "online"), m("c"), m("d", "unavailable")];
        expect(ids(groupServerMembers(items, true))).toEqual(["online:2", "b", "d", "offline:2", "a", "c"]);
    });

    it("omits an empty section", () => {
        expect(ids(groupServerMembers([m("a", "online")], true))).toEqual(["online:1", "a"]);
        expect(ids(groupServerMembers([m("a", "offline")], true))).toEqual(["offline:1", "a"]);
    });

    it("returns the list unchanged without presence", () => {
        const items = [m("a", "online"), m("b", "offline")];
        expect(groupServerMembers(items, false)).toBe(items);
    });

    it("keeps invites and the separator after the offline section", () => {
        const items: MemberWithSeparator[] = [m("a", "online"), m("b", "offline"), SEPARATOR, m("i", undefined, true)];
        expect(ids(groupServerMembers(items, true))).toEqual(["online:1", "a", "offline:1", "b", "sep", "i"]);
    });

    it("leaves a list of only invites alone", () => {
        const items = [m("i", undefined, true)];
        expect(groupServerMembers(items, true)).toBe(items);
    });
});
