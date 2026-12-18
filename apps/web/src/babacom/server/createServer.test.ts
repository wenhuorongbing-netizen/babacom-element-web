/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

// @vitest-environment happy-dom

import { describe, it, expect, vi, beforeEach } from "vitest";
import {
    EventType,
    JoinRule,
    Preset,
    RoomType,
    Visibility,
    type ICreateRoomOpts,
    type MatrixClient,
} from "matrix-js-sdk/src/matrix";

import { createServer } from "./createServer";
import {
    CATEGORIES_EVENT_TYPE,
    CHANNEL_EVENT_TYPE,
    CHILD_CATEGORY_FIELD,
    SERVER_EVENT_TYPE,
    SERVER_ROOM_VERSION,
    type CategoriesEventContent,
} from "./serverEvents";

const NAMES = { textCategory: "Text", voiceCategory: "Voice", textChannel: "general", voiceChannel: "Lounge" };

function stateOf(opts: ICreateRoomOpts, type: string): Record<string, unknown> | undefined {
    return opts.initial_state?.find((event) => event.type === type)?.content;
}

describe("createServer", () => {
    let client: MatrixClient;
    let createRoom: ReturnType<typeof vi.fn>;
    let sendStateEvent: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        let next = 0;
        const ids = ["!space:example.org", "!text:example.org", "!voice:example.org"];
        createRoom = vi.fn(async () => ({ room_id: ids[next++] }));
        sendStateEvent = vi.fn(async () => ({ event_id: "$child" }));
        client = {
            createRoom,
            sendStateEvent,
            getDomain: () => "example.org",
            uploadContent: vi.fn(async () => ({ content_uri: "mxc://example.org/icon" })),
        } as unknown as MatrixClient;
    });

    it("creates a server reachable only by link, with a text and a voice category", async () => {
        const result = await createServer(client, "  Friday games ", NAMES);
        expect(result).toEqual({
            spaceId: "!space:example.org",
            textChannelId: "!text:example.org",
            voiceChannelId: "!voice:example.org",
        });

        const space: ICreateRoomOpts = createRoom.mock.calls[0][0];
        expect(space).toMatchObject({
            name: "Friday games",
            preset: Preset.PublicChat,
            visibility: Visibility.Private,
            room_version: SERVER_ROOM_VERSION,
            creation_content: { type: RoomType.Space },
        });
        expect(stateOf(space, SERVER_EVENT_TYPE)).toEqual({ version: 1 });
        const { categories } = stateOf(space, CATEGORIES_EVENT_TYPE) as unknown as CategoriesEventContent;
        expect(categories.map((category) => category.name)).toEqual(["Text", "Voice"]);
        expect(new Set(categories.map((category) => category.id)).size).toBe(2);
        expect(stateOf(space, EventType.RoomAvatar)).toBeUndefined();
    });

    it("makes channels open to the server's members and lists each in its category", async () => {
        await createServer(client, "Friday games", NAMES);
        const space: ICreateRoomOpts = createRoom.mock.calls[0][0];
        const [textCategory, voiceCategory] = (
            stateOf(space, CATEGORIES_EVENT_TYPE) as unknown as CategoriesEventContent
        ).categories;

        const text: ICreateRoomOpts = createRoom.mock.calls[1][0];
        const voice: ICreateRoomOpts = createRoom.mock.calls[2][0];
        expect(text.name).toBe("general");
        expect(voice.name).toBe("Lounge");
        for (const channel of [text, voice]) {
            expect(channel.room_version).toBe(SERVER_ROOM_VERSION);
            expect(stateOf(channel, EventType.RoomJoinRules)).toEqual({
                join_rule: JoinRule.Restricted,
                allow: [{ type: "m.room_membership", room_id: "!space:example.org" }],
            });
            expect(stateOf(channel, EventType.SpaceParent)).toEqual({ via: ["example.org"], canonical: true });
        }
        expect(stateOf(text, CHANNEL_EVENT_TYPE)).toEqual({ kind: "text" });
        expect(stateOf(voice, CHANNEL_EVENT_TYPE)).toEqual({ kind: "voice" });

        expect(sendStateEvent).toHaveBeenCalledWith(
            "!space:example.org",
            EventType.SpaceChild,
            { via: ["example.org"], suggested: true, order: "m", [CHILD_CATEGORY_FIELD]: textCategory.id },
            "!text:example.org",
        );
        expect(sendStateEvent).toHaveBeenCalledWith(
            "!space:example.org",
            EventType.SpaceChild,
            { via: ["example.org"], suggested: true, order: "m", [CHILD_CATEGORY_FIELD]: voiceCategory.id },
            "!voice:example.org",
        );
    });

    it("uploads the icon and sets it as the server avatar", async () => {
        const icon = new File(["png"], "icon.png", { type: "image/png" });
        await createServer(client, "Friday games", NAMES, icon);
        expect(client.uploadContent).toHaveBeenCalledWith(icon);
        expect(stateOf(createRoom.mock.calls[0][0], EventType.RoomAvatar)).toEqual({ url: "mxc://example.org/icon" });
    });

    it("stops when the server cannot be created", async () => {
        createRoom.mockRejectedValueOnce(new Error("M_LIMIT_EXCEEDED"));
        await expect(createServer(client, "Friday games", NAMES)).rejects.toThrow("M_LIMIT_EXCEEDED");
        expect(createRoom).toHaveBeenCalledTimes(1);
        expect(sendStateEvent).not.toHaveBeenCalled();
    });
});
