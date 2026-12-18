/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { type MatrixClient, type MatrixEvent, type Room, EventType, KnownMembership } from "matrix-js-sdk/src/matrix";

import { isVideoRoom } from "../../utils/video-rooms";
import {
    type CategoriesEventContent,
    type ChannelEventContent,
    type ChannelKind,
    CATEGORIES_EVENT_TYPE,
    CHANNEL_EVENT_TYPE,
    CHILD_CATEGORY_FIELD,
} from "./serverEvents";

/** A channel of a server that the person has joined or been invited to. */
export interface ServerChannel {
    room: Room;
    kind: ChannelKind;
}

/** A category and its channels in display order. */
export interface ServerChannelGroup {
    /** The category id, or null for channels that sit in no known category. */
    id: string | null;
    /** The category name, or null for channels that sit in no known category. */
    name: string | null;
    channels: ServerChannel[];
}

/** A child's `order` when it is valid per the spec: up to 50 printable ASCII characters. */
function validOrder(order: unknown): string | undefined {
    if (typeof order !== "string" || order.length > 50) return undefined;
    return /^[\x20-\x7e]*$/.test(order) ? order : undefined;
}

/**
 * Sort space children by their `order`, then by when they were added, then by room ID, as the spec says. Children
 * without a valid order go last, so a channel added by another client lands at the end of its category.
 */
function compareChildren(a: MatrixEvent, b: MatrixEvent): number {
    const orderA = validOrder(a.getContent().order);
    const orderB = validOrder(b.getContent().order);
    if (orderA !== orderB) {
        if (orderA === undefined) return 1;
        if (orderB === undefined) return -1;
        return orderA < orderB ? -1 : 1;
    }
    if (a.getTs() !== b.getTs()) return a.getTs() - b.getTs();
    const idA = a.getStateKey()!;
    const idB = b.getStateKey()!;
    return idA < idB ? -1 : idA > idB ? 1 : 0;
}

/** The categories of a server, in the order the server lists them. */
export function getCategories(space: Room): CategoriesEventContent["categories"] {
    const content = space.currentState.getStateEvents(CATEGORIES_EVENT_TYPE, "")?.getContent<CategoriesEventContent>();
    if (!Array.isArray(content?.categories)) return [];
    return content.categories.filter(
        (category) => typeof category?.id === "string" && typeof category?.name === "string",
    );
}

/** Whether a channel is for text or voice: its own marker first, then whether it is a call room. */
export function getChannelKind(room: Room): ChannelKind {
    const kind = room.currentState.getStateEvents(CHANNEL_EVENT_TYPE, "")?.getContent<ChannelEventContent>()?.kind;
    if (kind === "text" || kind === "voice") return kind;
    return isVideoRoom(room) ? "voice" : "text";
}

/**
 * The channels of a server grouped by category, as the server's channel list shows them.
 *
 * Channels in no known category come first, as on Discord, in a group with a null id. Every category is listed, even
 * an empty one, so people can add channels to it. Channels the person has not joined or been invited to are left
 * out, and so are sub-spaces: BabaCom servers use categories instead.
 */
export function getServerChannels(client: MatrixClient, space: Room): ServerChannelGroup[] {
    const categories = getCategories(space);
    const groups = new Map<string | null, ServerChannelGroup>([[null, { id: null, name: null, channels: [] }]]);
    for (const category of categories) {
        groups.set(category.id, { id: category.id, name: category.name, channels: [] });
    }

    const childEvents = space.currentState.getStateEvents(EventType.SpaceChild).filter((ev) => ev.getContent()?.via);
    const sorted = [...childEvents].sort(compareChildren);
    for (const ev of sorted) {
        const room = client.getRoom(ev.getStateKey());
        if (!room || room.isSpaceRoom()) continue;
        const membership = room.getMyMembership();
        if (membership !== KnownMembership.Join && membership !== KnownMembership.Invite) continue;

        const categoryId = ev.getContent()[CHILD_CATEGORY_FIELD];
        const group = groups.get(typeof categoryId === "string" && groups.has(categoryId) ? categoryId : null)!;
        group.channels.push({ room, kind: getChannelKind(room) });
    }

    const uncategorised = groups.get(null)!;
    const listed = categories.map((category) => groups.get(category.id)!);
    return uncategorised.channels.length > 0 ? [uncategorised, ...listed] : listed;
}
