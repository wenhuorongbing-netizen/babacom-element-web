/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

// @vitest-environment happy-dom

import { describe, it, expect } from "vitest";
import { EventType, type MatrixClient, type MatrixEvent, type Room } from "matrix-js-sdk/src/matrix";
import { KnownMembership } from "matrix-js-sdk/src/types";

import { getCategories, getChannelKind, getServerChannels } from "./serverChannels";
import { CATEGORIES_EVENT_TYPE, CHANNEL_EVENT_TYPE, CHILD_CATEGORY_FIELD } from "./serverEvents";

function stateEvent(type: string, stateKey: string, content: object, ts = 1): MatrixEvent {
    return {
        getType: () => type,
        getStateKey: () => stateKey,
        getContent: () => content,
        getTs: () => ts,
    } as unknown as MatrixEvent;
}

interface RoomOptions {
    membership?: string;
    isSpace?: boolean;
    state?: MatrixEvent[];
    isCallRoom?: boolean;
}

function room(
    roomId: string,
    { membership = KnownMembership.Join, isSpace = false, state = [], isCallRoom = false }: RoomOptions = {},
): Room {
    return {
        roomId,
        isSpaceRoom: () => isSpace,
        isElementVideoRoom: () => false,
        isCallRoom: () => isCallRoom,
        getMyMembership: () => membership,
        currentState: {
            getStateEvents: (type: string, stateKey?: string) => {
                const matching = state.filter((ev) => ev.getType() === type);
                if (stateKey === undefined) return matching;
                return matching.find((ev) => ev.getStateKey() === stateKey) ?? null;
            },
        },
    } as unknown as Room;
}

const child = (roomId: string, category: string | undefined, order?: string, ts = 1): MatrixEvent =>
    stateEvent(EventType.SpaceChild, roomId, { via: ["example.org"], order, [CHILD_CATEGORY_FIELD]: category }, ts);

const categories = stateEvent(CATEGORIES_EVENT_TYPE, "", {
    categories: [
        { id: "text", name: "Text channels" },
        { id: "voice", name: "Voice channels" },
        { id: "empty", name: "Empty" },
    ],
});

function setup(children: MatrixEvent[], rooms: Room[]): { client: MatrixClient; space: Room } {
    const byId = new Map(rooms.map((r) => [r.roomId, r]));
    const client = { getRoom: (roomId: string) => byId.get(roomId) ?? null } as unknown as MatrixClient;
    const space = room("!server", { isSpace: true, state: [categories, ...children] });
    return { client, space };
}

const names = (groups: ReturnType<typeof getServerChannels>): Array<[string | null, string[]]> =>
    groups.map((group) => [group.id, group.channels.map((c) => c.room.roomId)]);

describe("getServerChannels", () => {
    it("groups channels by category in the server's order and sorts them by their order field", () => {
        const { client, space } = setup(
            [child("!b", "text", "n"), child("!a", "text", "m"), child("!v", "voice", "m"), child("!c", "text")],
            [room("!a"), room("!b"), room("!c"), room("!v")],
        );

        expect(names(getServerChannels(client, space))).toEqual([
            ["text", ["!a", "!b", "!c"]],
            ["voice", ["!v"]],
            ["empty", []],
        ]);
    });

    it("sorts channels without an order last, then by age and room ID", () => {
        const { client, space } = setup(
            [child("!z", "text", undefined, 1), child("!y", "text", undefined, 2), child("!x", "text", "a", 3)],
            [room("!x"), room("!y"), room("!z")],
        );
        expect(names(getServerChannels(client, space))[0]).toEqual(["text", ["!x", "!z", "!y"]]);
    });

    it("puts channels of no known category first, without a heading", () => {
        const { client, space } = setup(
            [child("!loose", undefined), child("!gone", "deleted-category"), child("!a", "text")],
            [room("!loose"), room("!gone"), room("!a")],
        );

        const groups = getServerChannels(client, space);
        expect(groups[0]).toMatchObject({ id: null, name: null });
        expect(names(groups)[0]).toEqual([null, ["!gone", "!loose"]]);
    });

    it("leaves out channels the person is not in, sub-spaces and children without via", () => {
        const noVia = stateEvent(EventType.SpaceChild, "!novia", {});
        const { client, space } = setup(
            [
                child("!left", "text"),
                child("!sub", "text"),
                child("!invited", "text"),
                child("!unknown", "text"),
                noVia,
            ],
            [
                room("!left", { membership: KnownMembership.Leave }),
                room("!sub", { isSpace: true }),
                room("!invited", { membership: KnownMembership.Invite }),
                room("!novia"),
            ],
        );

        expect(names(getServerChannels(client, space))[0]).toEqual(["text", ["!invited"]]);
    });
});

describe("getChannelKind", () => {
    it("uses the channel's own marker", () => {
        expect(getChannelKind(room("!v", { state: [stateEvent(CHANNEL_EVENT_TYPE, "", { kind: "voice" })] }))).toBe(
            "voice",
        );
    });

    it("falls back to whether the room is a call room", () => {
        expect(getChannelKind(room("!call", { isCallRoom: true }))).toBe("voice");
        expect(getChannelKind(room("!text", { state: [stateEvent(CHANNEL_EVENT_TYPE, "", { kind: "odd" })] }))).toBe(
            "text",
        );
    });
});

describe("getCategories", () => {
    it("drops malformed entries and copes with a missing event", () => {
        const bad = stateEvent(CATEGORIES_EVENT_TYPE, "", { categories: [{ id: "a", name: "A" }, { id: 3 }, null] });
        expect(getCategories(room("!s", { state: [bad] }))).toEqual([{ id: "a", name: "A" }]);
        expect(getCategories(room("!s"))).toEqual([]);
    });
});
