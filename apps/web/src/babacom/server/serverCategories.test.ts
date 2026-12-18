/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { describe, it, expect, vi } from "vitest";
import { type MatrixClient, type Room } from "matrix-js-sdk/src/matrix";

import { addCategory, nextChannelOrder, normaliseChannelName } from "./serverCategories";
import { CATEGORIES_EVENT_TYPE, CHILD_CATEGORY_FIELD } from "./serverEvents";

const child = (content: object): { getContent: () => object } => ({ getContent: () => content });

const spaceWith = (children: object[]): Room =>
    ({ currentState: { getStateEvents: () => children.map(child) } }) as unknown as Room;

describe("normaliseChannelName", () => {
    it("lowercases ASCII and joins words with hyphens for text channels", () => {
        expect(normaliseChannelName("  Game  Night ", "text")).toBe("game-night");
        expect(normaliseChannelName("Café 聊天 Room", "text")).toBe("café-聊天-room");
    });

    it("only trims voice channel names", () => {
        expect(normaliseChannelName("  Game Night ", "voice")).toBe("Game Night");
    });

    it("returns an empty string for blank names", () => {
        expect(normaliseChannelName("   ", "text")).toBe("");
    });
});

describe("nextChannelOrder", () => {
    const via = ["x"];

    it("starts at m in an empty category", () => {
        expect(nextChannelOrder(spaceWith([]), "cat")).toBe("m");
        expect(nextChannelOrder(spaceWith([{ via, [CHILD_CATEGORY_FIELD]: "other", order: "z" }]), "cat")).toBe("m");
    });

    it("sorts after every channel in the category and ignores other categories and removed children", () => {
        const space = spaceWith([
            { via, [CHILD_CATEGORY_FIELD]: "cat", order: "m" },
            { via, [CHILD_CATEGORY_FIELD]: "cat", order: "t" },
            { via, [CHILD_CATEGORY_FIELD]: "cat" },
            { via, [CHILD_CATEGORY_FIELD]: "other", order: "~" },
            { [CHILD_CATEGORY_FIELD]: "cat", order: "~" },
        ]);
        const order = nextChannelOrder(space, "cat");
        expect(order > "t").toBe(true);
        expect(order < "~").toBe(true);
    });

    it("keeps going when appended repeatedly", () => {
        let order = "m";
        for (let i = 0; i < 30; i++) {
            const next = nextChannelOrder(spaceWith([{ via, [CHILD_CATEGORY_FIELD]: "cat", order }]), "cat");
            expect(next > order).toBe(true);
            order = next;
        }
        expect(order.length).toBeLessThanOrEqual(50);
    });
});

describe("addCategory", () => {
    it("appends the category and keeps the existing ones", async () => {
        const sendStateEvent = vi.fn().mockResolvedValue({});
        const client = {
            getRoom: () => ({
                currentState: {
                    getStateEvents: () => ({ getContent: () => ({ categories: [{ id: "a", name: "Text" }] }) }),
                },
            }),
            sendStateEvent,
        } as unknown as MatrixClient;

        const id = await addCategory(client, "!s:x", "  Games ");
        expect(id).toHaveLength(8);
        expect(sendStateEvent).toHaveBeenCalledWith(
            "!s:x",
            CATEGORIES_EVENT_TYPE,
            {
                categories: [
                    { id: "a", name: "Text" },
                    { id, name: "Games" },
                ],
            },
            "",
        );
    });

    it("starts a list when the server has none", async () => {
        const sendStateEvent = vi.fn().mockResolvedValue({});
        const client = { getRoom: () => null, sendStateEvent } as unknown as MatrixClient;
        const id = await addCategory(client, "!s:x", "Games");
        expect(sendStateEvent.mock.calls[0][2]).toEqual({ categories: [{ id, name: "Games" }] });
    });
});
