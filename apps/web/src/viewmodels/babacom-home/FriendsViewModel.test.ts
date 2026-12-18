/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

// @vitest-environment happy-dom

import { EventEmitter } from "node:events";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { KnownMembership, MatrixError, type MatrixClient, type Room, UserEvent } from "matrix-js-sdk/src/matrix";

import { FriendsViewModel } from "./FriendsViewModel";

const ME = "@me:example.org";

interface RoomOptions {
    membership?: string;
    inviter?: string;
    other: string;
    otherMembership?: string;
    otherName?: string;
}

function room(
    roomId: string,
    {
        membership = KnownMembership.Join,
        inviter,
        other,
        otherMembership = KnownMembership.Join,
        otherName,
    }: RoomOptions,
): Room {
    return {
        roomId,
        getMyMembership: () => membership,
        getDMInviter: () => inviter,
        getMember: (userId: string) =>
            userId === other
                ? { membership: otherMembership, rawDisplayName: otherName, getMxcAvatarUrl: () => undefined }
                : null,
        getLastActiveTimestamp: () => 1,
    } as unknown as Room;
}

describe("FriendsViewModel", () => {
    let client: MatrixClient & EventEmitter & Record<string, ReturnType<typeof vi.fn>>;
    let rooms: Map<string, Room>;
    let dmUsers: Record<string, string>;
    let presence: Record<string, string>;
    let ignored: string[];
    let ensureDirectMessage: ReturnType<typeof vi.fn>;
    let openRoom: ReturnType<typeof vi.fn>;

    const createVm = (): FriendsViewModel =>
        new FriendsViewModel({
            client,
            directMessages: { getUserIdForRoomId: (roomId) => dmUsers[roomId] },
            navigation: { openRoom, ensureDirectMessage } as never,
        });
    const ids = (vm: FriendsViewModel): string[] => vm.getSnapshot().people.map((p) => p.userId);

    beforeEach(() => {
        rooms = new Map(
            [
                room("!ann", { other: "@ann:example.org", otherName: "Ann" }),
                room("!bob", { other: "@bob:example.org", otherName: "Bob" }),
                room("!cat", {
                    membership: KnownMembership.Invite,
                    inviter: "@cat:example.org",
                    other: "@cat:example.org",
                }),
                room("!dan", { other: "@dan:example.org", otherMembership: KnownMembership.Invite }),
            ].map((r) => [r.roomId, r]),
        );
        dmUsers = { "!ann": "@ann:example.org", "!bob": "@bob:example.org", "!dan": "@dan:example.org" };
        presence = { "@ann:example.org": "online", "@bob:example.org": "offline" };
        ignored = ["@eve:example.org"];
        ensureDirectMessage = vi.fn().mockResolvedValue("!new");
        openRoom = vi.fn();
        client = Object.assign(new EventEmitter(), {
            getSafeUserId: () => ME,
            getDomain: () => "example.org",
            getRoom: (roomId: string) => rooms.get(roomId) ?? null,
            getRooms: () => [...rooms.values()],
            getIgnoredUsers: () => ignored,
            getUser: (userId: string) => (presence[userId] ? { presence: presence[userId] } : null),
            getProfileInfo: vi.fn().mockResolvedValue({}),
            joinRoom: vi.fn().mockResolvedValue({}),
            leave: vi.fn().mockResolvedValue({}),
            kick: vi.fn().mockResolvedValue({}),
            setIgnoredUsers: vi.fn().mockResolvedValue({}),
        }) as never;
    });

    it("shows online friends first, all friends, requests and blocked people on their tabs", () => {
        const vm = createVm();
        expect(ids(vm)).toEqual(["@ann:example.org"]);
        expect(vm.getSnapshot().incomingRequests).toBe(1);
        expect(vm.getSnapshot().addFriend.example).toBe("@name:example.org");

        vm.setTab("all");
        expect(ids(vm)).toEqual(["@ann:example.org", "@bob:example.org"]);
        vm.setTab("pending");
        expect(vm.getSnapshot().people.map((p) => [p.userId, p.request])).toEqual([
            ["@cat:example.org", "incoming"],
            ["@dan:example.org", "outgoing"],
        ]);
        vm.setTab("blocked");
        expect(ids(vm)).toEqual(["@eve:example.org"]);
        vm.setTab("add");
        expect(ids(vm)).toEqual([]);
    });

    it("updates when someone comes online", () => {
        const vm = createVm();
        presence["@bob:example.org"] = "unavailable";
        client.emit(UserEvent.Presence as never);
        expect(vm.getSnapshot().people.map((p) => [p.userId, p.presence])).toEqual([
            ["@ann:example.org", "online"],
            ["@bob:example.org", "idle"],
        ]);
    });

    it("opens the direct message of a friend", () => {
        createVm().message("@ann:example.org");
        expect(openRoom).toHaveBeenCalledWith("!ann");
    });

    it("accepts and declines incoming requests, holding the buttons while it works", async () => {
        const vm = createVm();
        vm.setTab("pending");
        vm.accept("@cat:example.org");
        expect(vm.getSnapshot().people.find((p) => p.userId === "@cat:example.org")?.busy).toBe(true);
        await vi.waitFor(() => expect(vm.getSnapshot().people[0].busy).toBe(false));
        expect(client.joinRoom).toHaveBeenCalledWith("!cat");

        vm.decline("@cat:example.org");
        await vi.waitFor(() => expect(client.leave).toHaveBeenCalledWith("!cat"));
    });

    it("cancels an outgoing request by withdrawing the invite and leaving", async () => {
        createVm().cancelRequest("@dan:example.org");
        await vi.waitFor(() => expect(client.leave).toHaveBeenCalledWith("!dan"));
        expect(client.kick).toHaveBeenCalledWith("!dan", "@dan:example.org");
    });

    it("ignores answers that do not fit the person", () => {
        const vm = createVm();
        vm.accept("@ann:example.org");
        vm.cancelRequest("@cat:example.org");
        expect(client.joinRoom).not.toHaveBeenCalled();
        expect(client.kick).not.toHaveBeenCalled();
    });

    it("unblocks someone", async () => {
        createVm().unblock("@eve:example.org");
        await vi.waitFor(() => expect(client.setIgnoredUsers).toHaveBeenCalledWith([]));
    });

    describe("sending a friend request", () => {
        const send = async (userId: string): Promise<FriendsViewModel> => {
            const vm = createVm();
            vm.setTab("add");
            vm.setAddFriendId(userId);
            await vi.waitFor(() => expect(vm.getSnapshot().addFriend.userId).toBe(userId));
            await vm.sendFriendRequest();
            return vm;
        };

        it("checks the Matrix ID before sending", async () => {
            expect((await send("bob")).getSnapshot().addFriend.state).toBe("invalid");
            expect((await send(ME)).getSnapshot().addFriend.state).toBe("self");
            expect((await send("@ann:example.org")).getSnapshot().addFriend.state).toBe("already");
            expect(ensureDirectMessage).not.toHaveBeenCalled();
        });

        it("starts the direct message and clears the field", async () => {
            const vm = await send(" @zoe:example.org ");
            expect(ensureDirectMessage).toHaveBeenCalledWith("@zoe:example.org");
            expect(vm.getSnapshot().addFriend).toMatchObject({ state: "sent", sentTo: "@zoe:example.org", userId: "" });
        });

        it("says when nobody has that Matrix ID", async () => {
            vi.mocked(client.getProfileInfo).mockRejectedValue(new MatrixError({ errcode: "M_NOT_FOUND" }));
            expect((await send("@ghost:example.org")).getSnapshot().addFriend.state).toBe("notFound");
            expect(ensureDirectMessage).not.toHaveBeenCalled();
        });

        it("still sends when the profile is only hidden, and reports failures", async () => {
            vi.mocked(client.getProfileInfo).mockRejectedValue(new MatrixError({ errcode: "M_FORBIDDEN" }));
            ensureDirectMessage.mockRejectedValue(new Error("offline"));
            expect((await send("@zoe:example.org")).getSnapshot().addFriend.state).toBe("failed");
            expect(ensureDirectMessage).toHaveBeenCalled();
        });
    });
});
