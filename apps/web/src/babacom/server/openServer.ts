/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { ClientEvent, type MatrixClient, type Room } from "matrix-js-sdk/src/matrix";

import defaultDispatcher from "../../dispatcher/dispatcher";
import { Action } from "../../dispatcher/actions";
import { type ViewRoomPayload } from "../../dispatcher/payloads/ViewRoomPayload";
import { SDKContextClass } from "../../contexts/SDKContextClass";
import { type CreatedServer } from "./createServer";

/** Resolves once the room has come down sync. */
function waitForRoom(client: MatrixClient, roomId: string): Promise<Room> {
    const room = client.getRoom(roomId);
    if (room) return Promise.resolve(room);
    return new Promise((resolve) => {
        const onRoom = (newRoom: Room): void => {
            if (newRoom.roomId !== roomId) return;
            client.off(ClientEvent.Room, onRoom);
            resolve(newRoom);
        };
        client.on(ClientEvent.Room, onRoom);
    });
}

/** Select a newly created server in the server bar and open its text channel, as Discord does. */
export async function openServer(client: MatrixClient, server: CreatedServer): Promise<void> {
    await waitForRoom(client, server.spaceId);
    SDKContextClass.instance.spaceStore.setActiveSpace(server.spaceId, false);
    defaultDispatcher.dispatch<ViewRoomPayload>({
        action: Action.ViewRoom,
        room_id: server.textChannelId,
        joining: true,
        metricsTrigger: "Created",
    });
}
