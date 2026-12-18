/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { type MatrixClient, type Room } from "matrix-js-sdk/src/matrix";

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
    for (const parentId of spaces.getKnownParents(roomId)) {
        const parent = client.getRoom(parentId);
        if (isBabacomServer(parent)) return parent;
    }
    return null;
}
