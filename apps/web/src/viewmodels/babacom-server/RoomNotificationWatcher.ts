/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { type Room } from "matrix-js-sdk/src/matrix";

import { RoomNotificationStateStore } from "../../stores/notifications/RoomNotificationStateStore";
import { NotificationStateEvents } from "../../stores/notifications/NotificationState";
import { type RoomNotificationState } from "../../stores/notifications/RoomNotificationState";

/** Calls `onChange` whenever the unread state of any room it follows changes. */
export class RoomNotificationWatcher {
    private watched = new Map<string, RoomNotificationState>();

    public constructor(private readonly onChange: () => void) {}

    /** Follow exactly these rooms, dropping the ones no longer listed. */
    public watch(rooms: Room[]): void {
        const roomIds = new Set(rooms.map((room) => room.roomId));
        for (const [roomId, state] of this.watched) {
            if (!roomIds.has(roomId)) {
                state.off(NotificationStateEvents.Update, this.onChange);
                this.watched.delete(roomId);
            }
        }
        for (const room of rooms) {
            if (this.watched.has(room.roomId)) continue;
            const state = RoomNotificationStateStore.instance.getRoomState(room);
            state.on(NotificationStateEvents.Update, this.onChange);
            this.watched.set(room.roomId, state);
        }
    }

    public dispose(): void {
        this.watch([]);
    }
}
