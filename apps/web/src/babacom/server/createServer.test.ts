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
import { type RoomPowerLevelsEventContent } from "matrix-js-sdk/src/types";

import { createChannel, createServer } from "./createServer";
import {
    CATEGORIES_EVENT_TYPE,
    CHANNEL_EVENT_TYPE,
    CHILD_CATEGORY_FIELD,
    SERVER_EVENT_TYPE,
    SERVER_ROOM_VERSION,
    type CategoriesEventContent,
} from "./serverEvents";
import { OWNER_LEVEL, permissionKey, readLedger, serverPowerLevels } from "./serverPermissions";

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
            getSafeUserId: () => "@owner:example.org",
            getRoom: () => null,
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

    it("gives the owner the top level and everyone else the default permissions", async () => {
        await createServer(client, "Friday games", NAMES);
        const space: ICreateRoomOpts = createRoom.mock.calls[0][0];
        const ledger = readLedger(space.power_level_content_override!);
        expect(ledger.initialised).toBe(true);
        expect(ledger.users).toEqual({ "@owner:example.org": OWNER_LEVEL });
        expect(space.power_level_content_override).toMatchObject({ events_default: OWNER_LEVEL, invite: 0, kick: 100 });

        // Channels share the server's levels; the owner made them, so nothing is sent afterwards
        const text: ICreateRoomOpts = createRoom.mock.calls[1][0];
        expect(text.power_level_content_override).toMatchObject({
            users: { "@owner:example.org": OWNER_LEVEL },
            events_default: 0,
            events: { [EventType.RoomName]: OWNER_LEVEL, "org.matrix.msc3401.call.member": 0 },
        });
        expect(sendStateEvent).not.toHaveBeenCalledWith(
            expect.anything(),
            EventType.RoomPowerLevels,
            expect.anything(),
            "",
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

describe("createChannel", () => {
    const server = serverPowerLevels(
        {},
        {
            users: { "@owner:example.org": OWNER_LEVEL, "@mod:example.org": 97 },
            permissions: {
                administrator: 100,
                manage_server: 100,
                manage_channels: 97,
                manage_roles: 100,
                kick: 100,
                ban: 100,
                invite: 0,
                manage_messages: 100,
                mention_everyone: 100,
                send_messages: 0,
                connect_voice: 0,
                take_over_share: 100,
            },
            initialised: true,
        },
    );

    it("lets a member with a role create a channel, then drops them to their level in the server", async () => {
        const createRoom = vi.fn(async (_opts: ICreateRoomOpts) => ({ room_id: "!new:example.org" }));
        const sendStateEvent = vi.fn(async (..._args: unknown[]) => ({ event_id: "$e" }));
        const client = {
            createRoom,
            sendStateEvent,
            getDomain: () => "example.org",
            getSafeUserId: () => "@mod:example.org",
            getRoom: () => ({ currentState: { getStateEvents: () => ({ getContent: () => server }) } }),
        } as unknown as MatrixClient;

        await createChannel(client, "!space:example.org", "games", "text", "cat");

        const created: ICreateRoomOpts = createRoom.mock.calls[0][0];
        expect(created.power_level_content_override?.users).toEqual({
            "@owner:example.org": OWNER_LEVEL,
            "@mod:example.org": OWNER_LEVEL,
        });
        const [roomId, type, levels] = sendStateEvent.mock.calls.at(-1)! as [
            string,
            string,
            RoomPowerLevelsEventContent,
        ];
        expect([roomId, type]).toEqual(["!new:example.org", EventType.RoomPowerLevels]);
        expect(levels.users).toEqual({ "@owner:example.org": OWNER_LEVEL, "@mod:example.org": 97 });
        expect(levels.events![EventType.RoomName]).toBe(97);
        expect(levels.events![permissionKey("kick")]).toBeUndefined();
    });

    it("keeps Element's levels in a server made before roles", async () => {
        const createRoom = vi.fn(async (_opts: ICreateRoomOpts) => ({ room_id: "!new:example.org" }));
        const sendStateEvent = vi.fn(async (..._args: unknown[]) => ({ event_id: "$e" }));
        const client = {
            createRoom,
            sendStateEvent,
            getDomain: () => "example.org",
            getSafeUserId: () => "@owner:example.org",
            getRoom: () => ({ currentState: { getStateEvents: () => ({ getContent: () => ({ users: {} }) }) } }),
        } as unknown as MatrixClient;

        await createChannel(client, "!space:example.org", "games", "text", "cat");

        const created: ICreateRoomOpts = createRoom.mock.calls[0][0];
        expect(created.power_level_content_override?.users).toBeUndefined();
        expect(sendStateEvent).toHaveBeenCalledTimes(1);
    });
});
