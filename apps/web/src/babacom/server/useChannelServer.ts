/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { useCallback, useEffect, useState } from "react";
import { ClientEvent, type MatrixClient, type Room } from "matrix-js-sdk/src/matrix";

import { SDKContextClass } from "../../contexts/SDKContextClass";
import { useEventEmitter, useTypedEventEmitter } from "../../hooks/useEventEmitter";
import { UPDATE_TOP_LEVEL_SPACES } from "../../stores/spaces";
import type SpaceStoreClass from "../../stores/spaces/SpaceStore";
import { getChannelServer } from "./channelServer";

/** The part of the space store this needs, so tests can pass their own. */
export type ServerSpaces = Pick<SpaceStoreClass, "getKnownParents" | "on" | "off">;

/**
 * The BabaCom server a room is a channel of, kept up to date.
 *
 * After a reload a channel can load before its server, so this looks again whenever a room arrives or the list of
 * servers changes.
 *
 * @param client - The person's client.
 * @param roomId - The room to look up, or null for none.
 * @param spaces - Where to look up the room's parent spaces.
 */
export function useChannelServer(
    client: MatrixClient,
    roomId: string | null,
    spaces: ServerSpaces = SDKContextClass.instance.spaceStore,
): Room | null {
    const lookUp = useCallback(
        (): Room | null => (roomId === null ? null : getChannelServer(client, roomId, spaces)),
        [client, roomId, spaces],
    );
    const [server, setServer] = useState(lookUp);
    const update = useCallback((): void => setServer(lookUp()), [lookUp]);
    useEffect(update, [update]);
    useTypedEventEmitter(client, ClientEvent.Room, update);
    // The space store is an event emitter; the narrow type above only lists what this hook calls
    useEventEmitter(spaces as SpaceStoreClass, UPDATE_TOP_LEVEL_SPACES, update);
    return server;
}
