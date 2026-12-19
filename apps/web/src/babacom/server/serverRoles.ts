/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { type Room, EventType } from "matrix-js-sdk/src/matrix";
import { type RoomPowerLevelsEventContent } from "matrix-js-sdk/src/types";

import {
    type MemberRolesEventContent,
    type RolesEventContent,
    type ServerRole,
    MEMBER_ROLES_EVENT_TYPE,
    ROLES_EVENT_TYPE,
    memberRolesStateKey,
} from "./serverEvents";
import {
    type Permission,
    type PermissionLevels,
    type ServerLedger,
    EVERYONE_LEVEL,
    MAX_ROLES,
    OWNER_LEVEL,
    readLedger,
    roleLevel,
    serverPowerLevels,
} from "./serverPermissions";

/** Stands for the built-in @everyone role, which every member has and which sits below all other roles. */
export const EVERYONE = "everyone";

/** A role, or @everyone. */
export type RoleRef = string;

/** A server's roles as they stand, with each member's roles checked against what Matrix enforces. */
export interface RolesState {
    /** Roles from the highest to the lowest, without @everyone. */
    roles: ServerRole[];
    ledger: ServerLedger;
    /**
     * The roles each member holds, highest first. A role only counts when the member's power level reaches it, so
     * a role written in without the power behind it is not shown.
     */
    members: Map<string, string[]>;
    /** The server's current power levels. */
    powerLevels: RoomPowerLevelsEventContent;
}

/** What one change to a server's roles writes. */
export interface RolesChange {
    /** The server's new power levels, when the change affects who may do what. */
    powerLevels?: RoomPowerLevelsEventContent;
    roles?: RolesEventContent;
    /** New role lists, by user ID. */
    memberRoles?: Record<string, MemberRolesEventContent>;
}

/** Whether a role's checkbox for a permission is set by the role itself, comes from a lower role, or is off. */
export type PermissionState = "own" | "inherited" | "off";

const COLOR = /^#[0-9a-f]{6}$/i;
const MEMBER_PREFIX = memberRolesStateKey("");

function validRoles(content: Partial<RolesEventContent> | undefined): ServerRole[] {
    if (!Array.isArray(content?.roles)) return [];
    const seen = new Set<string>();
    const roles: ServerRole[] = [];
    for (const role of content.roles as Partial<ServerRole>[]) {
        if (typeof role?.id !== "string" || !role.id || seen.has(role.id) || typeof role.name !== "string") continue;
        seen.add(role.id);
        roles.push({
            id: role.id,
            name: role.name,
            color: typeof role.color === "string" && COLOR.test(role.color) ? role.color.toLowerCase() : null,
            hoist: role.hoist === true,
        });
        if (roles.length === MAX_ROLES) break;
    }
    return roles;
}

/** Read a server's roles, power levels and the roles each member holds. */
export function readRoles(space: Room): RolesState {
    const state = space.currentState;
    const powerLevels =
        state.getStateEvents(EventType.RoomPowerLevels, "")?.getContent<RoomPowerLevelsEventContent>() ?? {};
    const ledger = readLedger(powerLevels);
    const roles = validRoles(state.getStateEvents(ROLES_EVENT_TYPE, "")?.getContent<Partial<RolesEventContent>>());
    const levels = new Map(roles.map((role, index) => [role.id, roleLevel(index)]));

    const members = new Map<string, string[]>();
    for (const event of state.getStateEvents(MEMBER_ROLES_EVENT_TYPE)) {
        const key = event.getStateKey() ?? "";
        if (!key.startsWith(MEMBER_PREFIX)) continue;
        const userId = key.slice(MEMBER_PREFIX.length);
        const held = event.getContent<Partial<MemberRolesEventContent>>().roles;
        if (!Array.isArray(held)) continue;
        const userLevel = ledger.users[userId] ?? EVERYONE_LEVEL;
        const valid = roles
            .filter((role) => held.includes(role.id) && levels.get(role.id)! <= userLevel)
            .map((role) => role.id);
        if (valid.length) members.set(userId, valid);
    }
    return { roles, ledger, members, powerLevels };
}

/** The power level of a role, or of @everyone. */
export function levelOf(state: RolesState, role: RoleRef): number {
    if (role === EVERYONE) return EVERYONE_LEVEL;
    const index = state.roles.findIndex((r) => r.id === role);
    if (index < 0) throw new Error(`Unknown role ${role}`);
    return roleLevel(index);
}

/** How a permission shows on a role at the given level. */
export function permissionState(permissions: PermissionLevels, permission: Permission, level: number): PermissionState {
    if (permission !== "administrator" && permissions.administrator <= level) return "inherited";
    if (permissions[permission] < level) return "inherited";
    return permissions[permission] === level ? "own" : "off";
}

/** The level of whoever is owner. Owners keep it whatever roles they hold. */
function isOwner(state: RolesState, userId: string): boolean {
    return (state.ledger.users[userId] ?? EVERYONE_LEVEL) >= OWNER_LEVEL;
}

function withLedger(
    state: RolesState,
    users: Record<string, number>,
    permissions: PermissionLevels,
): RoomPowerLevelsEventContent {
    return serverPowerLevels(state.powerLevels, { users, permissions, initialised: true });
}

/** Power levels to write with a change that leaves the ledger alone, so an old server gets its levels set up. */
function initialisingLevels(state: RolesState): RoomPowerLevelsEventContent | undefined {
    return state.ledger.initialised ? undefined : withLedger(state, state.ledger.users, state.ledger.permissions);
}

/** Add a role at the bottom of the list, just above @everyone, with no permissions of its own. */
export function createRole(state: RolesState, role: ServerRole): RolesChange {
    if (state.roles.length >= MAX_ROLES) throw new Error("Too many roles");
    if (state.roles.some((r) => r.id === role.id)) throw new Error(`Role ${role.id} exists`);
    return { roles: { roles: [...state.roles, role] }, powerLevels: initialisingLevels(state) };
}

/** Rename, recolour or change whether a role shows separately in the member list. */
export function updateRole(
    state: RolesState,
    id: string,
    patch: Partial<Pick<ServerRole, "name" | "color" | "hoist">>,
): RolesChange {
    levelOf(state, id);
    return {
        roles: { roles: state.roles.map((role) => (role.id === id ? { ...role, ...patch } : role)) },
        powerLevels: initialisingLevels(state),
    };
}

/** Move each level according to the map, leaving levels no role had as they were. */
function remap(levels: Record<string, number>, moved: Map<number, number>): Record<string, number> {
    return Object.fromEntries(Object.entries(levels).map(([key, level]) => [key, moved.get(level) ?? level]));
}

/**
 * Put the roles in a new order. Every member and permission follows its role to the role's new level.
 *
 * @param order - All role ids, highest first.
 */
export function reorderRoles(state: RolesState, order: string[]): RolesChange {
    if (order.length !== state.roles.length || new Set(order).size !== order.length) {
        throw new Error("The new order must list every role once");
    }
    const moved = new Map(order.map((id, index) => [levelOf(state, id), roleLevel(index)]));
    const roles = order.map((id) => state.roles.find((role) => role.id === id)!);
    return {
        roles: { roles },
        powerLevels: withLedger(
            state,
            remap(state.ledger.users, moved),
            remap(state.ledger.permissions, moved) as PermissionLevels,
        ),
    };
}

/**
 * Delete a role. Its members lose it, and each permission it set passes to the role just above it, so the roles
 * above keep what they had.
 */
export function deleteRole(state: RolesState, id: string): RolesChange {
    const index = state.roles.findIndex((role) => role.id === id);
    if (index < 0) throw new Error(`Unknown role ${id}`);
    const deleted = roleLevel(index);
    const roles = state.roles.filter((role) => role.id !== id);
    // Roles below the deleted one move up a level
    const moved = new Map(state.roles.slice(index + 1).map((_, i) => [roleLevel(index + 1 + i), roleLevel(index + i)]));
    moved.set(deleted, index === 0 ? OWNER_LEVEL : deleted + 1);

    const permissions = remap(state.ledger.permissions, moved) as PermissionLevels;
    const users = remap(state.ledger.users, new Map([...moved].filter(([level]) => level !== deleted)));
    const memberRoles: Record<string, MemberRolesEventContent> = {};
    for (const [userId, held] of state.members) {
        if (!held.includes(id)) continue;
        memberRoles[userId] = { roles: held.filter((roleId) => roleId !== id) };
    }
    // Whoever was at the deleted role's level drops to their highest remaining role, so nobody ends up at the level
    // the role below moves into without holding it
    for (const [userId, level] of Object.entries(state.ledger.users)) {
        if (level !== deleted) continue;
        const remaining = memberRoles[userId]?.roles ?? [];
        const top = remaining.length ? roleLevel(roles.findIndex((role) => role.id === remaining[0])) : EVERYONE_LEVEL;
        if (top > EVERYONE_LEVEL) users[userId] = top;
        else delete users[userId];
    }
    return { roles: { roles }, powerLevels: withLedger(state, users, permissions), memberRoles };
}

/**
 * Turn a permission on or off for a role. On sets it at the role's level, so every role above has it too. Off
 * applies to a role that sets the permission itself, and passes it to the role just above, so only this role (and
 * any between it and a lower role holding the permission) loses it.
 */
export function setPermission(state: RolesState, role: RoleRef, permission: Permission, on: boolean): RolesChange {
    const level = levelOf(state, role);
    const permissions = { ...state.ledger.permissions };
    if (on && permissions[permission] > level) {
        permissions[permission] = level;
    } else if (!on && permissions[permission] === level) {
        const index = role === EVERYONE ? state.roles.length : state.roles.findIndex((r) => r.id === role);
        permissions[permission] = index === 0 ? OWNER_LEVEL : roleLevel(index - 1);
    }
    return { powerLevels: withLedger(state, state.ledger.users, permissions) };
}

/** Give a member exactly these roles. Their power level becomes that of their highest role; owners keep theirs. */
export function setMemberRoles(state: RolesState, userId: string, roleIds: string[]): RolesChange {
    for (const id of roleIds) levelOf(state, id);
    const held = state.roles.filter((role) => roleIds.includes(role.id)).map((role) => role.id);
    const users = { ...state.ledger.users };
    if (!isOwner(state, userId)) {
        if (held.length) users[userId] = levelOf(state, held[0]);
        else delete users[userId];
    }
    return {
        powerLevels: withLedger(state, users, state.ledger.permissions),
        memberRoles: { [userId]: { roles: held } },
    };
}

/**
 * The state once a change is written. Settings screens use it until sync brings the change back, so a second edit
 * made in between builds on the first instead of undoing it.
 */
export function withChange(state: RolesState, change: RolesChange): RolesState {
    const roles = change.roles?.roles ?? state.roles;
    const powerLevels = change.powerLevels ?? state.powerLevels;
    const ids = new Set(roles.map((role) => role.id));
    const members = new Map<string, string[]>();
    const changed = new Map(
        Object.entries(change.memberRoles ?? {}).map(([userId, content]) => [userId, content.roles]),
    );
    for (const [userId, held] of [...state.members, ...changed]) {
        const valid = roles.filter((role) => held.includes(role.id) && ids.has(role.id)).map((role) => role.id);
        if (valid.length) members.set(userId, valid);
        else members.delete(userId);
    }
    return { roles, powerLevels, ledger: readLedger(powerLevels), members };
}
