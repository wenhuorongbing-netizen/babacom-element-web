/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { EventEmitter } from "node:events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EventType, type MatrixClient, type Room, RoomStateEvent } from "matrix-js-sdk/src/matrix";

import { ServerRolesViewModel } from "./ServerRolesViewModel";
import { ROLES_EVENT_TYPE } from "../../babacom/server/serverEvents";
import { DEFAULT_PERMISSION_LEVELS, permissionKey, serverPowerLevels } from "../../babacom/server/serverPermissions";
import { applyRolesChange, RolesChangeNotAllowedError } from "../../babacom/server/writeRoles";

vi.mock("../../babacom/server/writeRoles", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../../babacom/server/writeRoles")>()),
    applyRolesChange: vi.fn(),
}));

const OWNER = "@owner:x";
const MOD = "@mod:x";

/** admin (99, administrator) > mod (98, kick + manage_roles) > fan (97); everyone sends messages. */
function setup(me: string) {
    let state: Record<string, object> = {
        [EventType.RoomPowerLevels]: serverPowerLevels(
            {},
            {
                users: { [OWNER]: 100, [MOD]: 98 },
                permissions: { ...DEFAULT_PERMISSION_LEVELS, administrator: 99, kick: 98, manage_roles: 98 },
                initialised: true,
            },
        ),
        [ROLES_EVENT_TYPE]: {
            roles: [
                { id: "admin", name: "Admins", color: "#e74c3c", hoist: true },
                { id: "mod", name: "Mods", color: null, hoist: false },
                { id: "fan", name: "Fans", color: null, hoist: false },
            ],
        },
    };
    const space = {
        roomId: "!space:x",
        getJoinedMemberCount: () => 5,
        currentState: {
            getStateEvents: (type: string, key?: string) => {
                if (key === undefined) return [];
                return state[type] ? { getStateKey: () => "", getContent: () => state[type] } : null;
            },
        },
    } as unknown as Room;
    const client = Object.assign(new EventEmitter(), { getSafeUserId: () => me }) as unknown as MatrixClient;
    /** Replace a state event, as sync would, and tell listeners. */
    const sync = (type: string, content: object): void => {
        state = { ...state, [type]: content };
        client.emit(RoomStateEvent.Events, { getRoomId: () => "!space:x" } as never, {} as never, null);
    };
    return { client, space, sync };
}

const create = (me: string) => {
    const fixture = setup(me);
    const vm = new ServerRolesViewModel({ client: fixture.client, space: fixture.space, newRoleName: "new role" });
    return { ...fixture, vm };
};

const permission = (vm: ServerRolesViewModel, id: string) =>
    vm.getSnapshot().editor.permissions.find((p) => p.id === id)!;

describe("ServerRolesViewModel", () => {
    beforeEach(() => {
        vi.mocked(applyRolesChange).mockReset().mockResolvedValue({ updated: 0, failed: 0 });
        vi.stubGlobal("crypto", { randomUUID: () => "new-id" });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    it("lists the roles above @everyone and opens the highest", () => {
        const { vm } = create(OWNER);
        const { roles, selectedId, editor, canCreate } = vm.getSnapshot();
        expect(roles.map((r) => r.id)).toEqual(["admin", "mod", "fan", "everyone"]);
        expect(roles[3].memberCount).toBe(5);
        expect(selectedId).toBe("admin");
        expect(editor).toMatchObject({ name: "Admins", color: "#e74c3c", hoist: true, editable: true });
        expect(canCreate).toBe(true);
        expect(permission(vm, "administrator").state).toBe("own");
        expect(permission(vm, "ban")).toEqual({ id: "ban", state: "inherited", editable: false });
    });

    it("locks roles at or above the person's own and permissions they don't hold", () => {
        const { vm } = create(MOD);
        expect(vm.getSnapshot().editor.editable).toBe(false);
        expect(vm.getSnapshot().editor.canDelete).toBe(false);
        vm.select("mod");
        expect(vm.getSnapshot().editor.editable).toBe(false);
        vm.select("fan");
        const { editor } = vm.getSnapshot();
        expect(editor.editable).toBe(true);
        // The mod holds kick, so can give it to a lower role, but not ban, which they lack
        expect(permission(vm, "kick")).toMatchObject({ state: "off", editable: true });
        expect(permission(vm, "ban")).toMatchObject({ state: "off", editable: false });
        // Moving fan up would put it level with the mod's own role
        expect(editor.canMoveUp).toBe(false);
        expect(editor.canDelete).toBe(true);
    });

    it("turns a permission on and shows it before sync catches up", async () => {
        const { vm, client, space } = create(OWNER);
        vm.select("fan");
        vm.setPermission("ban", true);
        expect(vm.getSnapshot().busy).toBe(true);
        await vi.waitFor(() => expect(vm.getSnapshot().busy).toBe(false));
        const [, , , change] = vi.mocked(applyRolesChange).mock.calls[0];
        expect(applyRolesChange).toHaveBeenCalledWith(client, space, expect.anything(), change);
        expect(change.powerLevels!.events![permissionKey("ban")]).toBe(97);
        expect(permission(vm, "ban").state).toBe("own");
    });

    it("creates a role and opens it", async () => {
        const { vm } = create(OWNER);
        await vm.createRole();
        const change = vi.mocked(applyRolesChange).mock.calls[0][3];
        expect(change.roles!.roles.at(-1)).toEqual({ id: "new-id", name: "new role", color: null, hoist: false });
        expect(vm.getSnapshot().selectedId).toBe("new-id");
        expect(vm.getSnapshot().roles.map((r) => r.id)).toEqual(["admin", "mod", "fan", "new-id", "everyone"]);
    });

    it("renames, recolours and moves a role", async () => {
        const { vm } = create(OWNER);
        vm.select("fan");
        vm.setName("  ");
        await vm.saveName();
        expect(vm.getSnapshot().error).toBe("nameRequired");
        vm.setName("Friends ");
        expect(vm.getSnapshot()).toMatchObject({ error: null, editor: { name: "Friends " } });
        await vm.saveName();
        expect(vi.mocked(applyRolesChange).mock.calls[0][3].roles!.roles[2].name).toBe("Friends");
        expect(vm.getSnapshot().editor.name).toBe("Friends");

        vm.setColor("#2ecc71");
        await vi.waitFor(() => expect(vm.getSnapshot().editor.color).toBe("#2ecc71"));
        vm.setHoist(true);
        await vi.waitFor(() => expect(vm.getSnapshot().editor.hoist).toBe(true));
        expect(vm.getSnapshot().editor.canMoveDown).toBe(false);
        vm.moveUp();
        await vi.waitFor(() =>
            expect(vm.getSnapshot().roles.map((r) => r.id)).toEqual(["admin", "fan", "mod", "everyone"]),
        );
    });

    it("asks before deleting a role", async () => {
        const { vm } = create(OWNER);
        vm.select("mod");
        await vm.deleteRole();
        expect(vm.getSnapshot().editor.confirmingDelete).toBe(true);
        expect(applyRolesChange).not.toHaveBeenCalled();
        vm.cancelDelete();
        expect(vm.getSnapshot().editor.confirmingDelete).toBe(false);
        await vm.deleteRole();
        await vm.deleteRole();
        expect(vm.getSnapshot().roles.map((r) => r.id)).toEqual(["admin", "fan", "everyone"]);
        expect(vm.getSnapshot().selectedId).toBe("admin");
    });

    it("explains a refused or failed change and keeps the old state", async () => {
        const { vm } = create(OWNER);
        vm.select("fan");
        vi.mocked(applyRolesChange).mockRejectedValueOnce(new RolesChangeNotAllowedError());
        vm.setPermission("ban", true);
        await vi.waitFor(() => expect(vm.getSnapshot().error).toBe("notAllowed"));
        expect(permission(vm, "ban").state).toBe("off");
        vi.mocked(applyRolesChange).mockRejectedValueOnce(new Error("offline"));
        vm.setHoist(true);
        await vi.waitFor(() => expect(vm.getSnapshot().error).toBe("failed"));
    });

    it("follows changes others make", async () => {
        vi.useFakeTimers();
        const { vm, sync } = create(OWNER);
        vm.select("fan");
        sync(ROLES_EVENT_TYPE, { roles: [{ id: "admin", name: "Admins", color: null, hoist: false }] });
        await vi.runAllTimersAsync();
        expect(vm.getSnapshot().roles.map((r) => r.id)).toEqual(["admin", "everyone"]);
        // The open role was deleted, so the highest opens instead
        expect(vm.getSnapshot().selectedId).toBe("admin");
        vm.dispose();
    });
});
