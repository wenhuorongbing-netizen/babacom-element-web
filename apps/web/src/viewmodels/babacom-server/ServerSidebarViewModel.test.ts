/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

// @vitest-environment happy-dom

import { EventEmitter } from "node:events";
import { describe, it, expect, vi, beforeEach } from "vitest";
import {
    ClientEvent,
    EventType,
    type MatrixClient,
    type MatrixEvent,
    type Room,
    type RoomMember,
} from "matrix-js-sdk/src/matrix";
import { KnownMembership } from "matrix-js-sdk/src/types";

import { CATEGORIES_EVENT_TYPE, CHANNEL_EVENT_TYPE, CHILD_CATEGORY_FIELD } from "../../babacom/server/serverEvents";
import { type CollapsedCategoriesStorage, ServerSidebarViewModel } from "./ServerSidebarViewModel";
import { type RoomViewStore } from "../../stores/RoomViewStore";

const { notifications, calls, callStore, profileStore } = await vi.hoisted(async () => {
    const { EventEmitter: Emitter } = await import("node:events");
    return {
        notifications: new Map<string, EventEmitter & { isUnread: boolean; isMention: boolean; count: number }>(),
        calls: new Map<string, EventEmitter & { participants: Map<RoomMember, Set<string>> }>(),
        callStore: new Emitter(),
        profileStore: Object.assign(new Emitter(), { displayName: "Alice", getHttpAvatarUrl: () => null }),
    };
});

vi.mock("../../stores/notifications/RoomNotificationStateStore", () => ({
    RoomNotificationStateStore: {
        instance: {
            getRoomState: (room: Room) => {
                if (!notifications.has(room.roomId)) {
                    notifications.set(
                        room.roomId,
                        Object.assign(new EventEmitter(), { isUnread: false, isMention: false, count: 0 }),
                    );
                }
                return notifications.get(room.roomId);
            },
        },
    },
}));
vi.mock("../../stores/CallStore", () => ({
    CallStore: { instance: Object.assign(callStore, { getCall: (roomId: string) => calls.get(roomId) ?? null }) },
    CallStoreEvent: { Call: "call" },
}));
vi.mock("../../stores/OwnProfileStore", () => ({ OwnProfileStore: { instance: profileStore } }));

function stateEvent(type: string, stateKey: string, content: object): MatrixEvent {
    return {
        getType: () => type,
        getStateKey: () => stateKey,
        getContent: () => content,
        getTs: () => 1,
    } as unknown as MatrixEvent;
}

function room(roomId: string, name: string, state: MatrixEvent[] = [], extra: object = {}): Room {
    return {
        roomId,
        name,
        isSpaceRoom: () => false,
        isElementVideoRoom: () => false,
        isCallRoom: () => false,
        getMyMembership: () => KnownMembership.Join,
        currentState: {
            getStateEvents: (type: string, stateKey?: string) => {
                const matching = state.filter((ev) => ev.getType() === type);
                return stateKey === undefined
                    ? matching
                    : (matching.find((ev) => ev.getStateKey() === stateKey) ?? null);
            },
            maySendStateEvent: () => true,
        },
        canInvite: () => true,
        ...extra,
    } as unknown as Room;
}

const child = (roomId: string, category: string, order: string): MatrixEvent =>
    stateEvent(EventType.SpaceChild, roomId, { via: ["example.org"], order, [CHILD_CATEGORY_FIELD]: category });

describe("ServerSidebarViewModel", () => {
    let client: MatrixClient & EventEmitter;
    let rooms: Map<string, Room>;
    let space: Room;
    let spaceState: MatrixEvent[];
    let roomViewStore: RoomViewStore & EventEmitter & { roomId: string | null };
    let navigation: Record<string, ReturnType<typeof vi.fn>>;
    let collapsedStorage: CollapsedCategoriesStorage & { saved: Map<string, string[]> };

    const createVm = (): ServerSidebarViewModel =>
        new ServerSidebarViewModel({
            client,
            space,
            roomViewStore,
            navigation: navigation as never,
            collapsedStorage,
        });

    beforeEach(() => {
        notifications.clear();
        calls.clear();
        rooms = new Map(
            [
                room("!general", "general"),
                room("!clips", "clips"),
                room("!voice", "Voice", [stateEvent(CHANNEL_EVENT_TYPE, "", { kind: "voice" })]),
            ].map((r) => [r.roomId, r]),
        );
        spaceState = [
            stateEvent(CATEGORIES_EVENT_TYPE, "", {
                categories: [
                    { id: "text", name: "Text channels" },
                    { id: "voice", name: "Voice channels" },
                ],
            }),
            child("!general", "text", "a"),
            child("!clips", "text", "b"),
            child("!voice", "voice", "a"),
        ];
        space = room("!server", "Game night", spaceState);
        client = Object.assign(new EventEmitter(), {
            getSafeUserId: () => "@alice:example.org",
            getRoom: (roomId: string) => rooms.get(roomId) ?? null,
        }) as unknown as MatrixClient & EventEmitter;
        roomViewStore = Object.assign(new EventEmitter(), {
            roomId: "!general" as string | null,
            getRoomId(this: { roomId: string | null }) {
                return this.roomId;
            },
        }) as unknown as RoomViewStore & EventEmitter & { roomId: string | null };
        navigation = {
            openRoom: vi.fn(),
            createChannel: vi.fn(),
            createCategory: vi.fn(),
            invite: vi.fn(),
            openServerSettings: vi.fn(),
            leaveServer: vi.fn(),
            openUserSettings: vi.fn(),
        };
        const saved = new Map<string, string[]>([["!server", ["voice"]]]);
        collapsedStorage = { saved, get: (id) => saved.get(id) ?? [], set: (id, ids) => saved.set(id, ids) };
    });

    it("lists the server's categories and channels with the open one, permissions and the person", () => {
        const vm = createVm();
        const { serverName, categories, canManageChannels, canInvite, user } = vm.getSnapshot();

        expect(serverName).toBe("Game night");
        expect(categories.map((c) => [c.name, c.collapsed, c.channels.map((ch) => ch.name)])).toEqual([
            ["Text channels", false, ["general", "clips"]],
            ["Voice channels", true, ["Voice"]],
        ]);
        expect(categories[0].channels[0].selected).toBe(true);
        expect(categories[1].channels[0].kind).toBe("voice");
        expect([canManageChannels, canInvite]).toEqual([true, true]);
        expect(user).toEqual({ id: "@alice:example.org", name: "Alice", avatarUrl: undefined });
    });

    it("follows unread state and mentions as they change", () => {
        const vm = createVm();
        const clips = notifications.get("!clips")!;
        Object.assign(clips, { isUnread: true, isMention: true, count: 2 });
        clips.emit("update");

        expect(vm.getSnapshot().categories[0].channels[1]).toMatchObject({ unread: true, mentions: 2 });
    });

    // The same table is in the home sidebar's test: both sidebars follow one rule
    it.each([
        ["mentions", { isUnread: true, isMention: true, count: 2 }, { unread: true, mentions: 2 }],
        ["plain unread", { isUnread: true, isNotification: true, count: 4 }, { unread: true, mentions: 0 }],
        [
            "a muted room",
            { isUnread: true, isNotification: true, muted: true, count: 4 },
            { unread: false, mentions: 0 },
        ],
    ])("shows %s the same way in every sidebar", (_name, state, expected) => {
        const vm = createVm();
        const notification = notifications.get("!clips")!;
        Object.assign(notification, state);
        notification.emit("update");
        expect(vm.getSnapshot().categories[0].channels[1]).toMatchObject(expected);
    });

    it("lists who is connected to a voice channel and follows changes", () => {
        const vm = createVm();
        const call = Object.assign(new EventEmitter(), { participants: new Map<RoomMember, Set<string>>() });
        calls.set("!voice", call);
        callStore.emit("call");

        const bob = { userId: "@bob:example.org", rawDisplayName: "Bob", getMxcAvatarUrl: () => undefined };
        call.participants = new Map([[bob as unknown as RoomMember, new Set(["DEVICE"])]]);
        call.emit("participants");

        expect(vm.getSnapshot().categories[1].channels[0].participants).toEqual([
            { id: "@bob:example.org", name: "Bob", avatarUrl: undefined },
        ]);
    });

    it("moves the selection when another room opens and picks up new channels", () => {
        const vm = createVm();
        roomViewStore.roomId = "!clips";
        roomViewStore.emit("update");
        expect(vm.getSnapshot().categories[0].channels.map((c) => c.selected)).toEqual([false, true]);

        rooms.set("!new", room("!new", "new"));
        spaceState.push(child("!new", "text", "c"));
        client.emit(ClientEvent.Room, rooms.get("!new"));
        expect(vm.getSnapshot().categories[0].channels.map((c) => c.name)).toEqual(["general", "clips", "new"]);
    });

    it("collapses and expands a category and remembers it", () => {
        const vm = createVm();
        vm.toggleCategory("text");
        expect(vm.getSnapshot().categories[0].collapsed).toBe(true);
        expect(collapsedStorage.saved.get("!server")).toEqual(["voice", "text"]);

        vm.toggleCategory("voice");
        expect(vm.getSnapshot().categories[1].collapsed).toBe(false);
        expect(collapsedStorage.saved.get("!server")).toEqual(["text"]);
    });

    it("hands the buttons to the app's navigation", () => {
        const vm = createVm();
        vm.openChannel("!clips");
        vm.createChannel("text");
        vm.createCategory();
        vm.invite();
        vm.openServerSettings();
        vm.leaveServer();
        vm.openUserSettings();

        expect(navigation.openRoom).toHaveBeenCalledWith("!clips");
        expect(navigation.createChannel).toHaveBeenCalledWith(space, "text");
        for (const action of ["createCategory", "invite", "openServerSettings", "leaveServer"]) {
            expect(navigation[action]).toHaveBeenCalledWith(space);
        }
        expect(navigation.openUserSettings).toHaveBeenCalled();
    });

    it("stops listening when disposed", () => {
        const vm = createVm();
        vm.dispose();
        expect(client.listenerCount(ClientEvent.Room)).toBe(0);
        expect(notifications.get("!clips")!.listenerCount("update")).toBe(0);
    });
});
