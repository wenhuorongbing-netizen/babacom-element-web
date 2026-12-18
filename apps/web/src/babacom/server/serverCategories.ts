/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { type MatrixClient, type Room, EventType } from "matrix-js-sdk/src/matrix";
import { type StateEvents } from "matrix-js-sdk/src/types";
import { secureRandomString } from "matrix-js-sdk/src/randomstring";
import { DEFAULT_ALPHABET } from "matrix-js-sdk/src/utils";

import { midPointsBetweenStrings } from "../../utils/stringOrderField";
import {
    type CategoriesEventContent,
    type ChannelKind,
    CATEGORIES_EVENT_TYPE,
    CHILD_CATEGORY_FIELD,
} from "./serverEvents";

/** Position of the first channel in a category, leaving room before and after it. */
const FIRST_ORDER = "m";
/** Longest order string Matrix allows. */
const MAX_ORDER_LENGTH = 50;
const LAST_CHARACTER = DEFAULT_ALPHABET[DEFAULT_ALPHABET.length - 1];

/**
 * Add a category at the end of a server's category list, keeping the existing ones.
 *
 * @returns The new category's ID.
 */
export async function addCategory(client: MatrixClient, spaceId: string, name: string): Promise<string> {
    const existing = client
        .getRoom(spaceId)
        ?.currentState.getStateEvents(CATEGORIES_EVENT_TYPE, "")
        ?.getContent<Partial<CategoriesEventContent>>().categories;
    const id = secureRandomString(8);
    const content: CategoriesEventContent = { categories: [...(existing ?? []), { id, name: name.trim() }] };
    await client.sendStateEvent(spaceId, CATEGORIES_EVENT_TYPE as keyof StateEvents, content as never, "");
    return id;
}

/** An order string that sorts after every channel already in the category, so a new channel goes last. */
export function nextChannelOrder(space: Room, categoryId: string): string {
    let max: string | undefined;
    for (const event of space.currentState.getStateEvents(EventType.SpaceChild)) {
        const content = event.getContent();
        // A removed child has empty content
        if (!Array.isArray(content.via) || content[CHILD_CATEGORY_FIELD] !== categoryId) continue;
        if (typeof content.order === "string" && content.order && (max === undefined || content.order > max)) {
            max = content.order;
        }
    }
    if (max === undefined) return FIRST_ORDER;

    const [after] = midPointsBetweenStrings(max, LAST_CHARACTER.repeat(max.length + 1), 1, MAX_ORDER_LENGTH);
    if (after && after > max) return after;
    // No room left to average in, so extend instead: a longer string with the same start sorts later
    return max.length < MAX_ORDER_LENGTH ? max + FIRST_ORDER : max;
}

/**
 * The name a channel is created with. Text channel names are lowercased (ASCII only) with spaces turned into
 * hyphens, as on Discord; other characters such as Chinese stay as typed. Voice names are only trimmed.
 */
export function normaliseChannelName(name: string, kind: ChannelKind): string {
    const trimmed = name.trim();
    if (kind === "voice") return trimmed;
    return trimmed.replace(/[A-Z]/g, (c) => c.toLowerCase()).replace(/\s+/g, "-");
}
