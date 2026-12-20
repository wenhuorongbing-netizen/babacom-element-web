/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { EventType } from "matrix-js-sdk/src/matrix";
import { type RoomPowerLevelsEventContent } from "matrix-js-sdk/src/types";

import { ElementCallEventType, ElementCallMemberEventType } from "../../call-types";
import {
    CATEGORIES_EVENT_TYPE,
    CHANNEL_EVENT_TYPE,
    MEMBER_ROLES_EVENT_TYPE,
    ROLES_EVENT_TYPE,
    SERVER_EVENT_TYPE,
    TAKEOVER_EVENT_TYPE,
} from "./serverEvents";

/**
 * What a role can allow, as on Discord. Each one is a set of Matrix power-level keys in the server and its channels.
 */
export const PERMISSIONS = [
    "administrator",
    "manage_server",
    "manage_channels",
    "manage_roles",
    "kick",
    "ban",
    "invite",
    "manage_messages",
    "mention_everyone",
    "send_messages",
    "connect_voice",
    "take_over_share",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

/** The lowest power level that holds each permission. */
export type PermissionLevels = Record<Permission, number>;

/** The owner's power level, above every role. */
export const OWNER_LEVEL = 100;
/** The power level of @everyone: members without a role. */
export const EVERYONE_LEVEL = 0;
/** The power level of the top role. Each role below it is one lower. */
export const TOP_ROLE_LEVEL = 99;
/** Most roles a server can have, which keeps every role above @everyone. */
export const MAX_ROLES = 50;

/** The power level of the role at this position in the role list, counted from the top. */
export function roleLevel(index: number): number {
    return TOP_ROLE_LEVEL - index;
}

/**
 * Permission levels of a new server: everyone can talk, join voice and invite, everything else is the owner's until
 * a role is given it.
 */
export const DEFAULT_PERMISSION_LEVELS: PermissionLevels = {
    administrator: OWNER_LEVEL,
    manage_server: OWNER_LEVEL,
    manage_channels: OWNER_LEVEL,
    manage_roles: OWNER_LEVEL,
    kick: OWNER_LEVEL,
    ban: OWNER_LEVEL,
    invite: EVERYONE_LEVEL,
    manage_messages: OWNER_LEVEL,
    mention_everyone: OWNER_LEVEL,
    send_messages: EVERYONE_LEVEL,
    connect_voice: EVERYONE_LEVEL,
    take_over_share: OWNER_LEVEL,
};

/**
 * Key in the server's power-level `events` map that records a permission's level. No event of this type is ever
 * sent; the entry is there so the level sits in the one place Matrix enforces, and only someone who already holds
 * the level can change it.
 */
export function permissionKey(permission: Permission): string {
    return `com.babacom.permission.${permission}`;
}

/** Who holds what in a server, read from and written to its power levels. */
export interface ServerLedger {
    /** Power level of each member above @everyone. */
    users: Record<string, number>;
    permissions: PermissionLevels;
    /** False for a server whose power levels predate roles and still have Element's defaults. */
    initialised: boolean;
}

/** Read a server's ledger from its power levels. */
export function readLedger(powerLevels: RoomPowerLevelsEventContent): ServerLedger {
    const events = powerLevels.events ?? {};
    let initialised = false;
    const permissions = { ...DEFAULT_PERMISSION_LEVELS };
    for (const permission of PERMISSIONS) {
        const level = events[permissionKey(permission)];
        if (typeof level === "number") {
            permissions[permission] = level;
            initialised = true;
        }
    }
    // A server whose roles predate this permission keeps today's rule: whoever may change roles may take over a share
    if (typeof events[permissionKey("take_over_share")] !== "number") {
        permissions.take_over_share = permissions.manage_roles;
    }
    const users: Record<string, number> = {};
    for (const [userId, level] of Object.entries(powerLevels.users ?? {})) {
        if (typeof level === "number" && level > EVERYONE_LEVEL) users[userId] = level;
    }
    return { users, permissions, initialised };
}

/** Each permission's level once administrator, which includes every permission, is taken into account. */
export function effectiveLevels(permissions: PermissionLevels): PermissionLevels {
    const result = { ...permissions };
    for (const permission of PERMISSIONS) {
        result[permission] = Math.min(permissions[permission], permissions.administrator);
    }
    return result;
}

/** Whether someone at this power level holds the permission. */
export function holds(permissions: PermissionLevels, permission: Permission, level: number): boolean {
    return level >= effectiveLevels(permissions)[permission];
}

const SERVER_SETTINGS_EVENTS = [
    EventType.RoomName,
    EventType.RoomAvatar,
    EventType.RoomTopic,
    EventType.RoomJoinRules,
    EventType.RoomHistoryVisibility,
    EventType.RoomGuestAccess,
    EventType.RoomCanonicalAlias,
];

const CHANNEL_SETTINGS_EVENTS = [...SERVER_SETTINGS_EVENTS, EventType.SpaceParent, CHANNEL_EVENT_TYPE];

/** Events only the owner may send, because they can break or take over the room. */
const OWNER_EVENTS = [EventType.RoomEncryption, EventType.RoomTombstone, EventType.RoomServerAcl];

function levelsFor(eventTypes: string[], level: number): Record<string, number> {
    return Object.fromEntries(eventTypes.map((type) => [type, level]));
}

/** The power-level keys both the server and its channels share. */
function sharedLevels(
    current: RoomPowerLevelsEventContent,
    ledger: ServerLedger,
    effective: PermissionLevels,
): RoomPowerLevelsEventContent {
    return {
        ...current,
        users: { ...ledger.users },
        users_default: EVERYONE_LEVEL,
        state_default: effective.administrator,
        invite: effective.invite,
        kick: effective.kick,
        ban: effective.ban,
        redact: effective.manage_messages,
        notifications: { ...current.notifications, room: effective.mention_everyone },
    };
}

/**
 * The server's power levels for a ledger. Keys BabaCom does not manage are kept from the current content.
 */
export function serverPowerLevels(
    current: RoomPowerLevelsEventContent,
    ledger: ServerLedger,
): RoomPowerLevelsEventContent {
    const effective = effectiveLevels(ledger.permissions);
    const permissionEntries = Object.fromEntries(
        PERMISSIONS.map((permission) => [permissionKey(permission), ledger.permissions[permission]]),
    );
    return {
        ...sharedLevels(current, ledger, effective),
        // Members never see the server's own timeline, so only the owner writes to it
        events_default: OWNER_LEVEL,
        events: {
            ...current.events,
            ...permissionEntries,
            ...levelsFor(SERVER_SETTINGS_EVENTS, effective.manage_server),
            ...levelsFor([EventType.SpaceChild, CATEGORIES_EVENT_TYPE], effective.manage_channels),
            ...levelsFor(
                [EventType.RoomPowerLevels, ROLES_EVENT_TYPE, MEMBER_ROLES_EVENT_TYPE],
                effective.manage_roles,
            ),
            ...levelsFor([SERVER_EVENT_TYPE, ...OWNER_EVENTS], OWNER_LEVEL),
        },
    };
}

/**
 * A channel's power levels, derived from its server's: the same members at the same levels, with the server's
 * permissions applied to the channel. Keys BabaCom does not manage are kept from the channel's current content.
 */
export function channelPowerLevels(
    current: RoomPowerLevelsEventContent,
    serverLevels: RoomPowerLevelsEventContent,
): RoomPowerLevelsEventContent {
    const ledger = readLedger(serverLevels);
    const effective = effectiveLevels(ledger.permissions);
    return {
        ...sharedLevels(current, ledger, effective),
        events_default: effective.send_messages,
        events: {
            ...current.events,
            ...levelsFor(CHANNEL_SETTINGS_EVENTS, effective.manage_channels),
            [EventType.RoomPowerLevels]: effective.manage_roles,
            [EventType.RoomPinnedEvents]: effective.manage_messages,
            ...levelsFor([ElementCallMemberEventType.name, ElementCallEventType.name], effective.connect_voice),
            [TAKEOVER_EVENT_TYPE]: effective.take_over_share,
            ...levelsFor([...OWNER_EVENTS, "im.vector.modular.widgets"], OWNER_LEVEL),
        },
    };
}

const TOP_LEVEL_KEYS = [
    "users_default",
    "events_default",
    "state_default",
    "ban",
    "redact",
    "kick",
    "invite",
] as const satisfies (keyof RoomPowerLevelsEventContent)[];

/** A user's power level in the given content. */
export function userLevel(powerLevels: RoomPowerLevelsEventContent, userId: string): number {
    return powerLevels.users?.[userId] ?? powerLevels.users_default ?? EVERYONE_LEVEL;
}

/** Whether Matrix lets someone at `myLevel` change one threshold entry from `before` to `after`. */
function thresholdChangeAllowed(before: number | undefined, after: number | undefined, myLevel: number): boolean {
    if (before === after) return true;
    return (before === undefined || before <= myLevel) && (after === undefined || after <= myLevel);
}

/** Keep each entry of `target` that Matrix allows, and the current value of each one it does not. */
function clampMap(
    current: Record<string, number> | undefined,
    target: Record<string, number> | undefined,
    allowed: (key: string, before: number | undefined, after: number | undefined) => boolean,
): Record<string, number> {
    const result: Record<string, number> = { ...target };
    for (const key of new Set([...Object.keys(current ?? {}), ...Object.keys(target ?? {})])) {
        const before = current?.[key];
        const after = target?.[key];
        if (allowed(key, before, after)) continue;
        if (before === undefined) delete result[key];
        else result[key] = before;
    }
    return result;
}

/**
 * The closest change to `target` that Matrix lets `userId` make to `current` (power-level auth rules of room
 * versions 1 to 11): every entry the person may not change keeps its current value.
 */
export function clampPowerLevels(
    current: RoomPowerLevelsEventContent,
    target: RoomPowerLevelsEventContent,
    userId: string,
): RoomPowerLevelsEventContent {
    const myLevel = userLevel(current, userId);
    const result: RoomPowerLevelsEventContent = { ...target };
    for (const key of TOP_LEVEL_KEYS) {
        if (!thresholdChangeAllowed(current[key], target[key], myLevel)) {
            if (current[key] === undefined) delete result[key];
            else result[key] = current[key];
        }
    }
    const threshold = (_key: string, before?: number, after?: number): boolean =>
        thresholdChangeAllowed(before, after, myLevel);
    result.events = clampMap(current.events, target.events, threshold);
    result.notifications = clampMap(current.notifications, target.notifications, threshold);
    result.users = clampMap(current.users, target.users, (key, before, after) => {
        if (before === after) return true;
        // Nobody may lower or remove someone at or above their own level, except themself
        if (key !== userId && before !== undefined && before >= myLevel) return false;
        return after === undefined || after <= myLevel;
    });
    return result;
}

/** Whether two power-level contents grant the same thing, ignoring key order. */
export function samePowerLevels(a: RoomPowerLevelsEventContent, b: RoomPowerLevelsEventContent): boolean {
    return stableStringify(a) === stableStringify(b);
}

function stableStringify(value: unknown): string {
    if (value === null || typeof value !== "object") return JSON.stringify(value);
    if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
    const entries = Object.entries(value as Record<string, unknown>)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
}

/** Whether Matrix lets `userId` change `current` into `target` in full. */
export function powerLevelChangeAllowed(
    current: RoomPowerLevelsEventContent,
    target: RoomPowerLevelsEventContent,
    userId: string,
): boolean {
    return samePowerLevels(clampPowerLevels(current, target, userId), target);
}
