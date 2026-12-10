/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

// @vitest-environment happy-dom

import { EventEmitter } from "node:events";
import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";
import {
    ClientEvent,
    ConnectionError,
    EventStatus,
    MatrixError,
    type MatrixClient,
    type MatrixEvent,
    type Room,
    SyncState,
} from "matrix-js-sdk/src/matrix";

import { AutoResender } from "./AutoResender";
import Resend from "./Resend";

function failedEvent(error: Error, status: EventStatus = EventStatus.NOT_SENT): MatrixEvent {
    return { status, error } as unknown as MatrixEvent;
}

function roomWith(...events: MatrixEvent[]): Room {
    return { getPendingEvents: () => events } as unknown as Room;
}

describe("AutoResender", () => {
    let resender: AutoResender;
    let client: MatrixClient & EventEmitter;
    let rooms: Room[];
    let resend: ReturnType<typeof vi.spyOn>;

    const emitSync = (state: SyncState, prev: SyncState | null): void => {
        client.emit(ClientEvent.Sync, state, prev);
    };
    /** The sync states a client goes through when it loses the connection and gets it back. */
    const cutOffAndRecover = (): void => {
        emitSync(SyncState.Error, SyncState.Syncing);
        emitSync(SyncState.Syncing, SyncState.Error);
    };

    beforeEach(() => {
        rooms = [];
        client = Object.assign(new EventEmitter(), { getRooms: () => rooms }) as unknown as MatrixClient & EventEmitter;
        resender = new AutoResender();
        resend = vi.spyOn(Resend, "resend").mockResolvedValue(undefined);
    });

    afterEach(() => {
        resender.stop();
        vi.restoreAllMocks();
    });

    it("resends events that failed for lack of a connection, in every room, once the connection is back", () => {
        const a = failedEvent(new ConnectionError("fetch failed"));
        const b = failedEvent(new ConnectionError("fetch failed"));
        const c = failedEvent(new MatrixError({ errcode: "M_UNKNOWN" }, 503));
        rooms.push(roomWith(a), roomWith(b, c));
        resender.start(client);

        emitSync(SyncState.Error, SyncState.Syncing);
        expect(resend).not.toHaveBeenCalled();
        emitSync(SyncState.Syncing, SyncState.Error);

        expect(resend.mock.calls).toEqual([
            [client, a],
            [client, b],
            [client, c],
        ]);
    });

    it("resends when the client was only reconnecting", () => {
        const a = failedEvent(new ConnectionError("fetch failed"));
        rooms.push(roomWith(a));
        resender.start(client);

        emitSync(SyncState.Reconnecting, SyncState.Syncing);
        emitSync(SyncState.Syncing, SyncState.Reconnecting);

        expect(resend).toHaveBeenCalledExactlyOnceWith(client, a);
    });

    it("leaves alone events that failed for another reason, or were cancelled or are already sending", () => {
        rooms.push(
            roomWith(
                failedEvent(new MatrixError({ errcode: "M_TOO_LARGE" }, 413)),
                failedEvent(new MatrixError({ errcode: "M_FORBIDDEN" }, 403)),
                failedEvent(new MatrixError({ errcode: "M_CONSENT_NOT_GIVEN" }, 403)),
                failedEvent(Object.assign(new Error("unknown devices"), { name: "UnknownDeviceError" })),
                failedEvent(new ConnectionError("fetch failed"), EventStatus.CANCELLED),
                failedEvent(new ConnectionError("fetch failed"), EventStatus.SENDING),
                failedEvent(new ConnectionError("fetch failed"), EventStatus.QUEUED),
                { status: EventStatus.NOT_SENT } as unknown as MatrixEvent,
            ),
        );
        resender.start(client);

        cutOffAndRecover();

        expect(resend).not.toHaveBeenCalled();
    });

    it("does not resend an event again while the first resend is still running", () => {
        resend.mockReturnValue(new Promise(() => {}));
        const a = failedEvent(new ConnectionError("fetch failed"));
        rooms.push(roomWith(a));
        resender.start(client);

        cutOffAndRecover();
        cutOffAndRecover();

        expect(resend).toHaveBeenCalledExactlyOnceWith(client, a);
    });

    it("does not resend on later sync changes that are not a reconnect", () => {
        const a = failedEvent(new ConnectionError("fetch failed"));
        rooms.push(roomWith(a));
        resender.start(client);

        emitSync(SyncState.Prepared, null);
        emitSync(SyncState.Syncing, SyncState.Prepared);
        emitSync(SyncState.Syncing, SyncState.Syncing);
        emitSync(SyncState.Stopped, SyncState.Syncing);

        expect(resend).not.toHaveBeenCalled();
    });

    it("resends an event that failed again on the next reconnect", async () => {
        const a = failedEvent(new ConnectionError("fetch failed"));
        rooms.push(roomWith(a));
        resender.start(client);

        cutOffAndRecover();
        await Promise.resolve();
        cutOffAndRecover();

        expect(resend).toHaveBeenCalledTimes(2);
    });

    it("stops listening when stopped", () => {
        rooms.push(roomWith(failedEvent(new ConnectionError("fetch failed"))));
        resender.start(client);
        resender.stop();

        expect(client.listenerCount(ClientEvent.Sync)).toBe(0);
        cutOffAndRecover();

        expect(resend).not.toHaveBeenCalled();
    });

    it("listens to only one client after being started twice", () => {
        resender.start(client);
        resender.start(client);

        expect(client.listenerCount(ClientEvent.Sync)).toBe(1);
    });
});
