/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

/**
 * State event that marks a space as a BabaCom server, which BabaCom shows with its own channel list and settings
 * instead of Element's space screens. State key "".
 */
export const SERVER_EVENT_TYPE = "com.babacom.server";

/** State event in a server listing its channel categories in display order. State key "". */
export const CATEGORIES_EVENT_TYPE = "com.babacom.categories";

/** State event in a channel saying whether it is a text or a voice channel. State key "". */
export const CHANNEL_EVENT_TYPE = "com.babacom.channel";

/**
 * Key in a channel's power-level `events` map that sets the level needed to take over another member's screen
 * share. No event of this type is ever sent. The call's lk-jwt service reads it from the call room's power levels.
 */
export const TAKEOVER_EVENT_TYPE = "com.babacom.screen_share.takeover";

/** Field of a server's `m.space.child` event naming the category the channel sits in. */
export const CHILD_CATEGORY_FIELD = "com.babacom.category";

/**
 * Room version for servers and channels. Room version 12 gives whoever creates a room a permanent top level in it,
 * so a member who created a channel would keep control of it after losing their role. Version 11 leaves power with
 * the server's roles.
 */
export const SERVER_ROOM_VERSION = "11";

/** Content of {@link SERVER_EVENT_TYPE}. */
export interface ServerEventContent {
    version: 1;
}

/** One channel category. */
export interface ServerCategory {
    /** Stable id that channels point at, so renaming a category keeps its channels. */
    id: string;
    name: string;
}

/** Content of {@link CATEGORIES_EVENT_TYPE}. */
export interface CategoriesEventContent {
    categories: ServerCategory[];
}

/** Whether a channel is for text chat or voice. */
export type ChannelKind = "text" | "voice";

/** Content of {@link CHANNEL_EVENT_TYPE}. */
export interface ChannelEventContent {
    kind: ChannelKind;
}

/**
 * State event in a server listing its roles from the highest to the lowest, without the built-in @everyone role.
 * State key "". It only names, colours and orders the roles; what each role may do lives in the server's
 * `m.room.power_levels`, which Matrix enforces.
 */
export const ROLES_EVENT_TYPE = "com.babacom.roles";

/**
 * State event in a server listing the roles one member holds. State key from {@link memberRolesStateKey}. Like the
 * role list it is for display: the member's power level is what Matrix enforces.
 */
export const MEMBER_ROLES_EVENT_TYPE = "com.babacom.member_roles";

/**
 * The state key of a member's {@link MEMBER_ROLES_EVENT_TYPE} event. It cannot be the bare user ID, because Matrix
 * only lets a user send a state key starting with "@" for themself.
 */
export function memberRolesStateKey(userId: string): string {
    return `member:${userId}`;
}

/** One role of a server. */
export interface ServerRole {
    /** Stable id, so renaming or moving a role keeps who holds it. */
    id: string;
    name: string;
    /** Name colour as "#rrggbb", or null for the default colour. */
    color: string | null;
    /** Whether the member list shows the role's members in a group of their own. */
    hoist: boolean;
}

/** Content of {@link ROLES_EVENT_TYPE}. */
export interface RolesEventContent {
    roles: ServerRole[];
}

/** Content of {@link MEMBER_ROLES_EVENT_TYPE}. */
export interface MemberRolesEventContent {
    roles: string[];
}
