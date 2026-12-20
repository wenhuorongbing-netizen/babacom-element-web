/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { describe, it, expect } from "vitest";
import { EventType } from "matrix-js-sdk/src/matrix";

import {
    type PermissionLevels,
    DEFAULT_PERMISSION_LEVELS,
    channelPowerLevels,
    clampPowerLevels,
    effectiveLevels,
    holds,
    permissionKey,
    powerLevelChangeAllowed,
    readLedger,
    roleLevel,
    samePowerLevels,
    serverPowerLevels,
} from "./serverPermissions";
import { MEMBER_ROLES_EVENT_TYPE, ROLES_EVENT_TYPE, TAKEOVER_EVENT_TYPE } from "./serverEvents";

const OWNER = "@owner:x";
const MOD = "@mod:x";

const permissions = (overrides: Partial<PermissionLevels>): PermissionLevels => ({
    ...DEFAULT_PERMISSION_LEVELS,
    ...overrides,
});

describe("roleLevel", () => {
    it("puts the top role at 99 and each role below one lower", () => {
        expect([0, 1, 2].map(roleLevel)).toEqual([99, 98, 97]);
    });
});

describe("readLedger", () => {
    it("reads each permission's level and every member above @everyone", () => {
        const ledger = readLedger({
            users: { [OWNER]: 100, [MOD]: 98, "@nobody:x": 0 },
            events: { [permissionKey("kick")]: 98 },
        });
        expect(ledger.initialised).toBe(true);
        expect(ledger.users).toEqual({ [OWNER]: 100, [MOD]: 98 });
        expect(ledger.permissions).toEqual(permissions({ kick: 98 }));
    });

    it("treats a server without permission entries as not set up, with the defaults", () => {
        const ledger = readLedger({ users: { [OWNER]: 100 }, kick: 50 });
        expect(ledger.initialised).toBe(false);
        expect(ledger.permissions).toEqual(DEFAULT_PERMISSION_LEVELS);
    });
});

describe("take_over_share", () => {
    it("is the owner's alone in a new server", () => {
        expect(DEFAULT_PERMISSION_LEVELS.take_over_share).toBe(100);
        expect(holds(DEFAULT_PERMISSION_LEVELS, "take_over_share", 100)).toBe(true);
        expect(holds(DEFAULT_PERMISSION_LEVELS, "take_over_share", 99)).toBe(false);
    });

    it("is held by an administrator role", () => {
        const levels = permissions({ administrator: 99 });
        expect(holds(levels, "take_over_share", 99)).toBe(true);
        expect(holds(levels, "take_over_share", 98)).toBe(false);
    });

    it("follows the manage-roles level in a server that has no entry for it", () => {
        const ledger = readLedger({
            users: { [OWNER]: 100 },
            events: { [permissionKey("manage_roles")]: 98, [permissionKey("kick")]: 97 },
        });
        expect(ledger.permissions.take_over_share).toBe(98);
    });

    it("reads its own entry when there is one", () => {
        const ledger = readLedger({
            events: { [permissionKey("manage_roles")]: 98, [permissionKey("take_over_share")]: 97 },
        });
        expect(ledger.permissions.take_over_share).toBe(97);
    });
});

describe("effectiveLevels and holds", () => {
    it("gives administrators every permission", () => {
        const levels = permissions({ administrator: 98, kick: 99 });
        expect(effectiveLevels(levels).kick).toBe(98);
        expect(effectiveLevels(levels).send_messages).toBe(0);
        expect(holds(levels, "ban", 98)).toBe(true);
        expect(holds(levels, "ban", 97)).toBe(false);
    });
});

describe("serverPowerLevels", () => {
    const levels = serverPowerLevels({ events: { "org.example.custom": 42 }, historical: 100 } as never, {
        users: { [OWNER]: 100, [MOD]: 98 },
        permissions: permissions({ manage_channels: 98, manage_roles: 99, kick: 98, mention_everyone: 98 }),
        initialised: true,
    });

    it("writes the ledger and maps each permission to the events it covers", () => {
        expect(levels).toMatchObject({
            users: { [OWNER]: 100, [MOD]: 98 },
            users_default: 0,
            events_default: 100,
            state_default: 100,
            invite: 0,
            kick: 98,
            ban: 100,
            redact: 100,
            notifications: { room: 98 },
        });
        expect(levels.events).toMatchObject({
            [permissionKey("manage_channels")]: 98,
            [EventType.SpaceChild]: 98,
            [EventType.RoomName]: 100,
            [EventType.RoomPowerLevels]: 99,
            [ROLES_EVENT_TYPE]: 99,
            [MEMBER_ROLES_EVENT_TYPE]: 99,
            [EventType.RoomTombstone]: 100,
        });
    });

    it("keeps keys BabaCom does not manage", () => {
        expect(levels.events!["org.example.custom"]).toBe(42);
        expect((levels as Record<string, unknown>).historical).toBe(100);
    });
});

describe("channelPowerLevels", () => {
    const server = serverPowerLevels(
        {},
        {
            users: { [OWNER]: 100, [MOD]: 98 },
            permissions: permissions({ administrator: 99, manage_channels: 98, send_messages: 97, connect_voice: 98 }),
            initialised: true,
        },
    );

    it("applies the server's members and permissions to the channel", () => {
        const levels = channelPowerLevels({ users: { "@creator:x": 100 }, events: { "m.custom": 5 } }, server);
        expect(levels.users).toEqual({ [OWNER]: 100, [MOD]: 98 });
        expect(levels).toMatchObject({ events_default: 97, state_default: 99, kick: 99 });
        expect(levels.events).toMatchObject({
            "m.custom": 5,
            [EventType.RoomName]: 98,
            [EventType.SpaceParent]: 98,
            [EventType.RoomPowerLevels]: 99,
            "org.matrix.msc3401.call.member": 98,
            [TAKEOVER_EVENT_TYPE]: 99,
            "im.vector.modular.widgets": 100,
        });
        expect(levels.events![permissionKey("kick")]).toBeUndefined();
    });

    it("writes the takeover level of the permission into every channel", () => {
        const withRole = serverPowerLevels(
            {},
            {
                users: { [OWNER]: 100, [MOD]: 98 },
                permissions: permissions({ take_over_share: 98 }),
                initialised: true,
            },
        );
        expect(channelPowerLevels({}, withRole).events![TAKEOVER_EVENT_TYPE]).toBe(98);
    });

    it("keeps today's takeover rule in a server whose roles predate the permission", () => {
        const old = {
            users: { [OWNER]: 100 },
            events: { [permissionKey("manage_roles")]: 99, [permissionKey("kick")]: 98 },
        };
        expect(channelPowerLevels({}, old).events![TAKEOVER_EVENT_TYPE]).toBe(99);
    });
});

describe("clampPowerLevels", () => {
    const current = {
        users: { [OWNER]: 100, [MOD]: 98, "@peer:x": 98, "@member:x": 50 },
        kick: 100,
        ban: 98,
        events: { [EventType.RoomName]: 100, [EventType.SpaceChild]: 98 },
        notifications: { room: 100 },
    };

    it("lets someone change only what is at or below their level", () => {
        const target = {
            users: { [OWNER]: 0, [MOD]: 97, "@peer:x": 0, "@member:x": 97, "@new:x": 99 },
            kick: 98,
            ban: 0,
            events: { [EventType.RoomName]: 98, [EventType.SpaceChild]: 0 },
            notifications: { room: 0 },
        };
        expect(clampPowerLevels(current, target, MOD)).toEqual({
            // The owner and a peer at the same level stay; the moderator may lower themself
            users: { [OWNER]: 100, [MOD]: 97, "@peer:x": 98, "@member:x": 97 },
            kick: 100,
            ban: 0,
            events: { [EventType.RoomName]: 100, [EventType.SpaceChild]: 0 },
            notifications: { room: 100 },
        });
        expect(powerLevelChangeAllowed(current, target, MOD)).toBe(false);
        expect(powerLevelChangeAllowed(current, target, OWNER)).toBe(true);
    });

    it("drops entries someone could not add and keeps ones they could not remove", () => {
        const clamped = clampPowerLevels(current, { users: { [MOD]: 98 }, events: { "m.new": 99 } }, MOD);
        expect(clamped.users).toEqual({ [OWNER]: 100, [MOD]: 98, "@peer:x": 98 });
        expect(clamped.events).toEqual({ [EventType.RoomName]: 100 });
    });
});

describe("samePowerLevels", () => {
    it("ignores key order and undefined entries", () => {
        expect(
            samePowerLevels({ users: { a: 1, b: 2 }, kick: 50 }, { kick: 50, users: { b: 2, a: 1 }, ban: undefined }),
        ).toBe(true);
        expect(samePowerLevels({ users: { a: 1 } }, { users: { a: 2 } })).toBe(false);
    });
});
