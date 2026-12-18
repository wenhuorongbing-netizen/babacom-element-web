/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { EventType, type MatrixClient, type Room } from "matrix-js-sdk/src/matrix";

import { SDKContextClass } from "../../contexts/SDKContextClass";
import { isBabacomServer, serversEnabled } from "./serverState";

/** The part of the space store this needs, so tests can pass their own. */
export interface ParentLookup {
    getKnownParents: (roomId: string) => Set<string>;
}

/**
 * The BabaCom server a room is a channel of, or null when the room is not a server channel or servers are off.
 *
 * @param client - The person's client.
 * @param roomId - The room to look up.
 * @param spaces - Where to look up the room's parent spaces.
 */
export function getChannelServer(
    client: MatrixClient,
    roomId: string,
    spaces: ParentLookup = SDKContextClass.instance.spaceStore,
): Room | null {
    if (!serversEnabled()) return null;
    // The space store learns parents from the servers' child lists only after it has loaded, which can be after the
    // channel first renders on a reload, so the channel's own parent events count too.
    const parentEvents = client.getRoom(roomId)?.currentState.getStateEvents(EventType.SpaceParent) ?? [];
    const parentIds = new Set([
        ...spaces.getKnownParents(roomId),
        ...parentEvents.map((event) => event.getStateKey()!),
    ]);
    for (const parentId of parentIds) {
        const parent = client.getRoom(parentId);
        if (isBabacomServer(parent)) return parent;
    }
    return null;
}
