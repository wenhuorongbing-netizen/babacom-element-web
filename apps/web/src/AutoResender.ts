/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import {
    ClientEvent,
    ConnectionError,
    EventStatus,
    MatrixError,
    SyncState,
    type MatrixClient,
    type MatrixEvent,
} from "matrix-js-sdk/src/matrix";

import Resend from "./Resend";

/** Gateway statuses: a proxy in front of the homeserver could not reach it, so the server never saw the event. */
const GATEWAY_STATUSES = [502, 503, 504];

/** Sync states that mean the client is in contact with the server. */
const CONNECTED_STATES = [SyncState.Syncing, SyncState.Prepared, SyncState.Catchup];

/** Sync states a client is in while it has no contact with the server. */
const CUT_OFF_STATES = [SyncState.Error, SyncState.Reconnecting];

/**
 * Whether `event` is unsent only because the connection failed, so that sending it again can work.
 * Anything the server refused, and anything that failed before it was sent (encryption, unknown devices), is not.
 */
function failedForConnection(event: MatrixEvent): boolean {
    if (event.status !== EventStatus.NOT_SENT) return false;
    const { error } = event;
    if (error instanceof ConnectionError) return true;
    return (
        error instanceof MatrixError && error.httpStatus !== undefined && GATEWAY_STATUSES.includes(error.httpStatus)
    );
}

/**
 * Sends the messages that failed for lack of a connection again, once the client is back in contact with the server.
 * The user does not have to click "Retry all". Messages are resent with the transaction ID they already have, so the
 * server keeps one copy even if the first try did arrive. Nothing should call methods on it apart from start / stop.
 */
export class AutoResender {
    private static instance: AutoResender | undefined;

    private client: MatrixClient | undefined;
    /** Events being resent right now, so that a quick second reconnect does not send them twice. */
    private readonly resending = new WeakSet<MatrixEvent>();

    public static sharedInstance(): AutoResender {
        AutoResender.instance ??= new AutoResender();
        return AutoResender.instance;
    }

    public start(client: MatrixClient): void {
        this.stop();
        this.client = client;
        client.on(ClientEvent.Sync, this.onSync);
    }

    public stop(): void {
        this.client?.off(ClientEvent.Sync, this.onSync);
        this.client = undefined;
    }

    private onSync = (state: SyncState, prevState: SyncState | null): void => {
        if (!CONNECTED_STATES.includes(state) || prevState === null || !CUT_OFF_STATES.includes(prevState)) return;
        this.resendFailed();
    };

    private resendFailed(): void {
        const client = this.client;
        if (!client) return;
        for (const room of client.getRooms()) {
            for (const event of room.getPendingEvents()) {
                if (!failedForConnection(event) || this.resending.has(event)) continue;
                this.resending.add(event);
                void Resend.resend(client, event).finally(() => this.resending.delete(event));
            }
        }
    }
}
