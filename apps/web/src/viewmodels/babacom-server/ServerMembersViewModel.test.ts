/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { EventEmitter } from "node:events";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EventType, type MatrixClient, type Room, RoomStateEvent } from "matrix-js-sdk/src/matrix";

import { ServerMembersViewModel } from "./ServerMembersViewModel";
import { MEMBER_ROLES_EVENT_TYPE, memberRolesStateKey, ROLES_EVENT_TYPE } from "../../babacom/server/serverEvents";
import { DEFAULT_PERMISSION_LEVELS, serverPowerLevels } from "../../babacom/server/serverPermissions";
import { applyRolesChange } from "../../babacom/server/writeRoles";

vi.mock("../../babacom/server/writeRoles", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../../babacom/server/writeRoles")>()),
    applyRolesChange: vi.fn(),
}));

const OWNER = "@owner:x";
const MOD = "@mod:x";
const BOB = "@bob:x";

/** admin (99) > mod (98, manage_roles, held by MOD) > fan (97). */
function create(me: string) {
    const memberRoles = [{ key: memberRolesStateKey(MOD), content: { roles: ["mod"] } }];
    const state: Record<string, object> = {
        [EventType.RoomPowerLevels]: serverPowerLevels(
            {},
            {
                users: { [OWNER]: 100, [MOD]: 98 },
                permissions: { ...DEFAULT_PERMISSION_LEVELS, manage_roles: 98 },
                initialised: true,
            },
        ),
        [ROLES_EVENT_TYPE]: {
            roles: [
                { id: "admin", name: "Admins", color: "#e74c3c", hoist: false },
                { id: "mod", name: "Mods", color: null, hoist: false },
                { id: "fan", name: "Fans", color: null, hoist: false },
            ],
        },
    };
    const member = (userId: string, name: string) => ({ userId, name, getMxcAvatarUrl: () => undefined });
    const members = [member(BOB, "bob"), member(MOD, "Mia"), member(OWNER, "Zed")];
    const space = Object.assign(new EventEmitter(), {
        roomId: "!space:x",
        getJoinedMembers: () => members,
        currentState: {
            getStateEvents: (type: string, key?: string) => {
                if (key === undefined) {
                    if (type !== MEMBER_ROLES_EVENT_TYPE) return [];
                    return memberRoles.map((e) => ({ getStateKey: () => e.key, getContent: () => e.content }));
                }
                return state[type] ? { getStateKey: () => "", getContent: () => state[type] } : null;
            },
        },
    }) as unknown as Room & EventEmitter;
    const client = Object.assign(new EventEmitter(), { getSafeUserId: () => me }) as unknown as MatrixClient;
    const vm = new ServerMembersViewModel({ client, space });
    return { vm, space, members, member };
}

const row = (vm: ServerMembersViewModel, userId: string) => vm.getSnapshot().members.find((m) => m.userId === userId)!;

describe("ServerMembersViewModel", () => {
    beforeEach(() => {
        vi.mocked(applyRolesChange).mockReset().mockResolvedValue({ updated: 0, failed: 0 });
    });

    it("lists the owner first, then members by name, with their roles", () => {
        const { vm } = create(OWNER);
        expect(vm.getSnapshot().members.map((m) => m.userId)).toEqual([OWNER, BOB, MOD]);
        expect(row(vm, OWNER).owner).toBe(true);
        expect(row(vm, MOD).roles).toEqual([{ id: "mod", name: "Mods", color: null, removable: true }]);
        expect(row(vm, BOB).assignable.map((r) => r.id)).toEqual(["admin", "mod", "fan"]);
    });

    it("lets someone who manages roles give only roles below their own, and not to people at or above them", () => {
        const { vm } = create(MOD);
        expect(row(vm, BOB).assignable.map((r) => r.id)).toEqual(["fan"]);
        // The mod's own role is not below them, so they can't take it from themself
        expect(row(vm, MOD).roles[0].removable).toBe(false);
        expect(row(vm, MOD).assignable.map((r) => r.id)).toEqual(["fan"]);
        expect(row(vm, OWNER).assignable).toEqual([]);
    });

    it("gives nothing to people without 管理身份组", () => {
        const { vm } = create(BOB);
        expect(row(vm, BOB).assignable).toEqual([]);
        expect(row(vm, MOD).roles[0].removable).toBe(false);
    });

    it("gives and takes roles", async () => {
        const { vm } = create(OWNER);
        vm.addRole(BOB, "fan");
        await vi.waitFor(() => expect(row(vm, BOB).roles.map((r) => r.id)).toEqual(["fan"]));
        const change = vi.mocked(applyRolesChange).mock.calls[0][3];
        expect(change.memberRoles).toEqual({ [BOB]: { roles: ["fan"] } });
        expect(change.powerLevels!.users![BOB]).toBe(97);

        vm.removeRole(MOD, "mod");
        await vi.waitFor(() => expect(row(vm, MOD).roles).toEqual([]));
        expect(vi.mocked(applyRolesChange).mock.calls[1][3].memberRoles).toEqual({ [MOD]: { roles: [] } });
    });

    it("explains a failed change", async () => {
        const { vm } = create(OWNER);
        vi.mocked(applyRolesChange).mockRejectedValueOnce(new Error("offline"));
        vm.addRole(BOB, "fan");
        await vi.waitFor(() => expect(vm.getSnapshot().error).toBe("failed"));
        expect(row(vm, BOB).roles).toEqual([]);
    });

    it("searches by name or Matrix ID and follows joins", () => {
        const { vm, space, members, member } = create(OWNER);
        vm.setQuery("MI");
        expect(vm.getSnapshot().members.map((m) => m.userId)).toEqual([MOD]);
        vm.setQuery("bob:x");
        expect(vm.getSnapshot().members.map((m) => m.userId)).toEqual([BOB]);
        vm.setQuery("bob");
        members.push(member("@bobby:x", "Bobby"));
        space.emit(RoomStateEvent.Members);
        expect(vm.getSnapshot().members.map((m) => m.userId)).toEqual([BOB, "@bobby:x"]);
    });
});
