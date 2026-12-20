/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

// @vitest-environment happy-dom

import { EventEmitter } from "node:events";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ClientEvent, KnownMembership, type MatrixClient, type Room, UserEvent } from "matrix-js-sdk/src/matrix";

import { HomeSidebarViewModel, type HomeSpaces } from "./HomeSidebarViewModel";
import { type RoomViewStore } from "../../stores/RoomViewStore";
import { MetaSpace } from "../../stores/spaces";

const { notifications, profileStore } = await vi.hoisted(async () => {
    const { EventEmitter: Emitter } = await import("node:events");
    return {
        notifications: new Map<
            string,
            EventEmitter & { isUnread: boolean; isMention: boolean; isNotification: boolean; count: number }
        >(),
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
                        Object.assign(new EventEmitter(), {
                            isUnread: false,
                            isMention: false,
                            isNotification: false,
                            count: 0,
                        }),
                    );
                }
                return notifications.get(room.roomId);
            },
        },
    },
}));
vi.mock("../../stores/OwnProfileStore", () => ({ OwnProfileStore: { instance: profileStore } }));

const ME = "@alice:example.org";

function room(roomId: string, name: string, extra: object = {}): Room {
    return {
        roomId,
        name,
        isSpaceRoom: () => false,
        getMyMembership: () => KnownMembership.Join,
        getDMInviter: () => undefined,
        getMember: (userId: string) => ({ membership: KnownMembership.Join, getMxcAvatarUrl: () => undefined, userId }),
        getMxcAvatarUrl: () => null,
        getJoinedMemberCount: () => 3,
        getLastActiveTimestamp: () => 1,
        ...extra,
    } as unknown as Room;
}

describe("HomeSidebarViewModel", () => {
    let client: MatrixClient & EventEmitter;
    let rooms: Map<string, Room>;
    let presence: Record<string, string>;
    let roomViewStore: RoomViewStore & EventEmitter & { roomId: string | null };
    let spaces: HomeSpaces;
    let navigation: Record<string, ReturnType<typeof vi.fn>>;
    const dmUsers: Record<string, string> = { "!ann": "@ann:example.org", "!cat": "@cat:example.org" };

    const createVm = (): HomeSidebarViewModel =>
        new HomeSidebarViewModel({
            client,
            roomViewStore,
            spaces,
            directMessages: { getUserIdForRoomId: (roomId) => dmUsers[roomId] },
            navigation: navigation as never,
        });

    beforeEach(() => {
        notifications.clear();
        presence = { "@ann:example.org": "online" };
        rooms = new Map(
            [
                room("!ann", "Ann", { getLastActiveTimestamp: () => 5 }),
                room("!crew", "Raid crew", { getLastActiveTimestamp: () => 9 }),
                room("!party", "Party", { getMyMembership: () => KnownMembership.Invite }),
                room("!cat", "Cat", {
                    getMyMembership: () => KnownMembership.Invite,
                    getDMInviter: () => "@cat:example.org",
                }),
            ].map((r) => [r.roomId, r]),
        );
        client = Object.assign(new EventEmitter(), {
            getSafeUserId: () => ME,
            getRoom: (roomId: string) => rooms.get(roomId) ?? null,
            getRooms: () => [...rooms.values()],
            getIgnoredUsers: () => [],
            getUser: (userId: string) => (presence[userId] ? { presence: presence[userId] } : null),
        }) as unknown as MatrixClient & EventEmitter;
        roomViewStore = Object.assign(new EventEmitter(), {
            roomId: null as string | null,
            getRoomId(this: { roomId: string | null }) {
                return this.roomId;
            },
        }) as unknown as RoomViewStore & EventEmitter & { roomId: string | null };
        spaces = Object.assign(new EventEmitter(), {
            getSpaceFilteredRoomIds: () => new Set(rooms.keys()),
        }) as unknown as HomeSpaces;
        navigation = {
            openRoom: vi.fn(),
            openHome: vi.fn(),
            startDirectMessage: vi.fn(),
            search: vi.fn(),
            openUserSettings: vi.fn(),
        };
    });

    it("lists invitations first, then the most recently active, leaving friend requests to the friends page", () => {
        const vm = createVm();
        expect(vm.getSnapshot().conversations.map((c) => c.id)).toEqual(["!party", "!crew", "!ann"]);
        expect(vm.getSnapshot().incomingRequests).toBe(1);
        expect(vm.getSnapshot().friendsSelected).toBe(true);
        expect(vm.getSnapshot().user).toEqual({ id: ME, name: "Alice", avatarUrl: undefined });
    });

    it("describes direct messages by the other person and group chats by their size", () => {
        const conversations = createVm().getSnapshot().conversations;
        expect(conversations.find((c) => c.id === "!ann")).toMatchObject({
            dm: { userId: "@ann:example.org", presence: "online" },
            invited: false,
        });
        expect(conversations.find((c) => c.id === "!crew")).toMatchObject({ dm: null, memberCount: 3 });
        expect(conversations.find((c) => c.id === "!party")).toMatchObject({ invited: true });
    });

    it("follows the open room, presence, and home changes", () => {
        const vm = createVm();

        roomViewStore.roomId = "!crew";
        roomViewStore.emit("update");
        expect(vm.getSnapshot().friendsSelected).toBe(false);
        expect(vm.getSnapshot().conversations.find((c) => c.id === "!crew")?.selected).toBe(true);

        presence["@ann:example.org"] = "unavailable";
        client.emit(UserEvent.Presence as never);
        expect(vm.getSnapshot().conversations.find((c) => c.id === "!ann")?.dm?.presence).toBe("idle");

        rooms.set("!new", room("!new", "New", { getLastActiveTimestamp: () => 99 }));
        spaces.emit(MetaSpace.Home);
        expect(vm.getSnapshot().conversations.map((c) => c.id)).toContain("!new");

        rooms.delete("!new");
        client.emit(ClientEvent.Room as never);
        expect(vm.getSnapshot().conversations.map((c) => c.id)).not.toContain("!new");
    });

    it("shows unread and mention counts and updates when they change", () => {
        const vm = createVm();
        const state = notifications.get("!ann")!;
        Object.assign(state, { isUnread: true, isMention: true, count: 2 });
        state.emit("update");
        expect(vm.getSnapshot().conversations.find((c) => c.id === "!ann")).toMatchObject({
            unread: true,
            mentions: 2,
        });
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
        const notification = notifications.get("!crew")!;
        Object.assign(notification, state);
        notification.emit("update");
        expect(vm.getSnapshot().conversations.find((c) => c.id === "!crew")).toMatchObject(expected);
    });

    it("counts every unread message of a direct message", () => {
        const vm = createVm();
        const state = notifications.get("!ann")!;
        Object.assign(state, { isUnread: true, isNotification: true, count: 3 });
        state.emit("update");
        expect(vm.getSnapshot().conversations.find((c) => c.id === "!ann")).toMatchObject({
            unread: true,
            mentions: 3,
        });
    });

    it("stops listening once disposed", () => {
        const vm = createVm();
        vm.dispose();
        expect(client.listenerCount(ClientEvent.Room)).toBe(0);
        expect(notifications.get("!ann")!.listenerCount("update")).toBe(0);
    });

    it("sends each button to its destination", () => {
        const vm = createVm();
        vm.openFriends();
        vm.openConversation("!crew");
        vm.startConversation();
        vm.search();
        vm.openUserSettings();
        expect(navigation.openHome).toHaveBeenCalled();
        expect(navigation.openRoom).toHaveBeenCalledWith("!crew");
        expect(navigation.startDirectMessage).toHaveBeenCalled();
        expect(navigation.search).toHaveBeenCalled();
        expect(navigation.openUserSettings).toHaveBeenCalled();
    });
});
