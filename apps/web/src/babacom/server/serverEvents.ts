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
