/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { describe, it, expect } from "vitest";
import { type Room, EventType } from "matrix-js-sdk/src/matrix";

import {
    type RolesState,
    EVERYONE,
    createRole,
    deleteRole,
    levelOf,
    permissionState,
    readRoles,
    reorderRoles,
    setMemberRoles,
    setPermission,
    updateRole,
    withChange,
} from "./serverRoles";
import { MEMBER_ROLES_EVENT_TYPE, ROLES_EVENT_TYPE, type ServerRole, memberRolesStateKey } from "./serverEvents";
import {
    DEFAULT_PERMISSION_LEVELS,
    MAX_ROLES,
    permissionKey,
    readLedger,
    serverPowerLevels,
} from "./serverPermissions";

const OWNER = "@owner:x";
const ADMIN = "@admin:x";
const MOD = "@mod:x";
const MEMBER = "@member:x";

const role = (id: string, extra: Partial<ServerRole> = {}): ServerRole => ({
    id,
    name: id,
    color: null,
    hoist: false,
    ...extra,
});

interface FakeEvent {
    type: string;
    key: string;
    content: object;
}

function spaceWith(events: FakeEvent[]): Room {
    const getStateEvents = (type: string, key?: string): unknown => {
        const matching = events
            .filter((e) => e.type === type && (key === undefined || e.key === key))
            .map((e) => ({ getStateKey: () => e.key, getContent: () => e.content }));
        return key === undefined ? matching : (matching[0] ?? null);
    };
    return { currentState: { getStateEvents } } as unknown as Room;
}

/** admin (99, administrator) > mod (98, kick + manage_channels) > fan (97, coloured); everyone sends messages. */
function server(): RolesState {
    const levels = serverPowerLevels(
        {},
        {
            users: { [OWNER]: 100, [ADMIN]: 99, [MOD]: 98 },
            permissions: { ...DEFAULT_PERMISSION_LEVELS, administrator: 99, kick: 98, manage_channels: 98 },
            initialised: true,
        },
    );
    return readRoles(
        spaceWith([
            { type: EventType.RoomPowerLevels, key: "", content: levels },
            {
                type: ROLES_EVENT_TYPE,
                key: "",
                content: { roles: [role("admin"), role("mod", { hoist: true }), role("fan", { color: "#AA3300" })] },
            },
            { type: MEMBER_ROLES_EVENT_TYPE, key: memberRolesStateKey(ADMIN), content: { roles: ["admin", "fan"] } },
            { type: MEMBER_ROLES_EVENT_TYPE, key: memberRolesStateKey(MOD), content: { roles: ["fan", "mod"] } },
            // Written in without the power level behind it
            { type: MEMBER_ROLES_EVENT_TYPE, key: memberRolesStateKey(MEMBER), content: { roles: ["admin"] } },
        ]),
    );
}

describe("readRoles", () => {
    it("reads roles in order and each member's roles, highest first", () => {
        const state = server();
        expect(state.roles.map((r) => r.id)).toEqual(["admin", "mod", "fan"]);
        expect(state.roles[2].color).toBe("#aa3300");
        expect(state.members.get(ADMIN)).toEqual(["admin", "fan"]);
        expect(state.members.get(MOD)).toEqual(["mod", "fan"]);
    });

    it("ignores roles a member's power level does not reach", () => {
        expect(server().members.has(MEMBER)).toBe(false);
    });

    it("drops malformed and duplicate roles and stops at the limit", () => {
        const many = Array.from({ length: MAX_ROLES + 5 }, (_, i) => role(`r${i}`));
        const state = readRoles(
            spaceWith([
                {
                    type: ROLES_EVENT_TYPE,
                    key: "",
                    content: { roles: [{ id: 1 }, role("a", { color: "red" }), role("a"), ...many] },
                },
            ]),
        );
        expect(state.roles[0]).toEqual(role("a"));
        expect(state.roles).toHaveLength(MAX_ROLES);
        expect(state.ledger.initialised).toBe(false);
    });
});

describe("permissionState", () => {
    const { permissions } = server().ledger;

    it("shows a permission as the role's own, inherited from below, or off", () => {
        expect(permissionState(permissions, "kick", 98)).toBe("own");
        expect(permissionState(permissions, "send_messages", 98)).toBe("inherited");
        expect(permissionState(permissions, "ban", 98)).toBe("off");
    });

    it("shows everything as inherited for an administrator role", () => {
        expect(permissionState(permissions, "administrator", 99)).toBe("own");
        expect(permissionState(permissions, "ban", 99)).toBe("inherited");
    });
});

describe("createRole and updateRole", () => {
    it("adds a role at the bottom without touching levels", () => {
        const change = createRole(server(), role("new"));
        expect(change.roles!.roles.map((r) => r.id)).toEqual(["admin", "mod", "fan", "new"]);
        expect(change.powerLevels).toBeUndefined();
    });

    it("sets up the levels of a server made before roles", () => {
        const state = readRoles(
            spaceWith([{ type: EventType.RoomPowerLevels, key: "", content: { users: { [OWNER]: 100 } } }]),
        );
        const change = createRole(state, role("new"));
        expect(readLedger(change.powerLevels!).initialised).toBe(true);
    });

    it("refuses a duplicate id and renames in place", () => {
        expect(() => createRole(server(), role("mod"))).toThrow();
        const change = updateRole(server(), "fan", { name: "Fans", color: "#112233" });
        expect(change.roles!.roles[2]).toEqual(role("fan", { name: "Fans", color: "#112233" }));
        expect(() => updateRole(server(), "missing", { name: "x" })).toThrow();
    });
});

describe("setPermission", () => {
    it("turns a permission on at the role's level, so roles above have it too", () => {
        const change = setPermission(server(), "fan", "ban", true);
        expect(readLedger(change.powerLevels!).permissions.ban).toBe(97);
    });

    it("turns a permission off by passing it to the role above", () => {
        const change = setPermission(server(), "mod", "kick", false);
        expect(readLedger(change.powerLevels!).permissions.kick).toBe(99);
    });

    it("passes a permission from @everyone to the lowest role, and from the top role to the owner", () => {
        expect(readLedger(setPermission(server(), EVERYONE, "invite", false).powerLevels!).permissions.invite).toBe(97);
        const top = setPermission(server(), "admin", "administrator", false);
        expect(readLedger(top.powerLevels!).permissions.administrator).toBe(100);
    });

    it("leaves inherited permissions alone", () => {
        const change = setPermission(server(), "admin", "kick", false);
        expect(readLedger(change.powerLevels!).permissions.kick).toBe(98);
    });
});

describe("setMemberRoles", () => {
    it("gives the member the level of their highest role", () => {
        const change = setMemberRoles(server(), MEMBER, ["fan", "mod"]);
        expect(readLedger(change.powerLevels!).users[MEMBER]).toBe(98);
        expect(change.memberRoles).toEqual({ [MEMBER]: { roles: ["mod", "fan"] } });
    });

    it("drops a member with no roles back to @everyone and keeps the owner's level", () => {
        expect(readLedger(setMemberRoles(server(), MOD, []).powerLevels!).users[MOD]).toBeUndefined();
        expect(readLedger(setMemberRoles(server(), OWNER, ["fan"]).powerLevels!).users[OWNER]).toBe(100);
    });

    it("refuses unknown roles", () => {
        expect(() => setMemberRoles(server(), MEMBER, ["nope"])).toThrow();
    });
});

describe("reorderRoles", () => {
    it("moves members and permissions with their roles", () => {
        const change = reorderRoles(server(), ["mod", "admin", "fan"]);
        const ledger = readLedger(change.powerLevels!);
        expect(change.roles!.roles.map((r) => r.id)).toEqual(["mod", "admin", "fan"]);
        expect(ledger.users).toEqual({ [OWNER]: 100, [ADMIN]: 98, [MOD]: 99 });
        expect(ledger.permissions).toMatchObject({
            administrator: 98,
            kick: 99,
            manage_channels: 99,
            send_messages: 0,
        });
    });

    it("refuses an order that does not list every role once", () => {
        expect(() => reorderRoles(server(), ["mod", "admin"])).toThrow();
        expect(() => reorderRoles(server(), ["mod", "mod", "fan"])).toThrow();
    });
});

describe("deleteRole", () => {
    it("removes the role from its members and moves the roles below up", () => {
        const change = deleteRole(server(), "mod");
        const ledger = readLedger(change.powerLevels!);
        expect(change.roles!.roles.map((r) => r.id)).toEqual(["admin", "fan"]);
        expect(change.memberRoles).toEqual({ [MOD]: { roles: ["fan"] } });
        // The moderator keeps only "fan", which moved up to 98
        expect(ledger.users).toEqual({ [OWNER]: 100, [ADMIN]: 99, [MOD]: 98 });
        // The deleted role's permissions pass to the role above it
        expect(ledger.permissions).toMatchObject({ kick: 99, manage_channels: 99 });
    });

    it("hands the top role's permissions to the owner", () => {
        const ledger = readLedger(deleteRole(server(), "admin").powerLevels!);
        expect(ledger.permissions.administrator).toBe(100);
        expect(ledger.users).toEqual({ [OWNER]: 100, [ADMIN]: 98, [MOD]: 99 });
    });

    it("drops someone at the deleted level without the role to @everyone", () => {
        const state = server();
        state.ledger.users["@stray:x"] = 98;
        expect(readLedger(deleteRole(state, "mod").powerLevels!).users["@stray:x"]).toBeUndefined();
    });
});

describe("levelOf", () => {
    it("knows @everyone and refuses unknown roles", () => {
        expect(levelOf(server(), EVERYONE)).toBe(0);
        expect(() => levelOf(server(), "nope")).toThrow();
        expect(permissionKey("kick")).toBe("com.babacom.permission.kick");
    });
});

describe("withChange", () => {
    it("shows a change before sync brings it back", () => {
        const state = server();
        const after = withChange(state, deleteRole(state, "mod"));
        expect(after.roles.map((r) => r.id)).toEqual(["admin", "fan"]);
        expect(after.members.get(MOD)).toEqual(["fan"]);
        expect(after.ledger.permissions.kick).toBe(99);
        // fan moves up into the deleted role's level, and MOD with it
        expect(after.ledger.users[MOD]).toBe(98);
    });

    it("keeps what the change leaves alone", () => {
        const state = server();
        const after = withChange(state, setMemberRoles(state, MEMBER, ["fan"]));
        expect(after.roles).toBe(state.roles);
        expect(after.members.get(MEMBER)).toEqual(["fan"]);
        expect(after.members.get(MOD)).toEqual(state.members.get(MOD));
    });
});
