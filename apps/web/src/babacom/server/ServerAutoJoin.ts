/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import {
    ClientEvent,
    EventType,
    RoomEvent,
    RoomStateEvent,
    SyncState,
    type MatrixClient,
    type MatrixEvent,
    type Room,
} from "matrix-js-sdk/src/matrix";
import { KnownMembership, type RoomPowerLevelsEventContent } from "matrix-js-sdk/src/types";
import { logger } from "matrix-js-sdk/src/logger";

import { isBabacomServer, serversEnabled } from "./serverState";
import { SERVER_EVENT_TYPE } from "./serverEvents";
import { holds, readLedger } from "./serverPermissions";
import { syncServerChannels } from "./writeRoles";

/**
 * Puts members of a BabaCom server into all of its channels, as on Discord: joining a server shows every channel,
 * and a channel added later appears for everyone without a click.
 *
 * It joins each channel listed in a server the user is in, unless the user is already in it or banned from it.
 * A channel the server does not let the user into (a private channel without an invite) fails once and is left alone
 * until the next start. Nothing should call methods on it apart from start / stop.
 */
export class ServerAutoJoin {
    private static instance: ServerAutoJoin | undefined;

    private client: MatrixClient | undefined;
    /** Channels already tried in this session, so a refused join is not repeated on every state change. */
    private readonly tried = new Set<string>();

    public static sharedInstance(): ServerAutoJoin {
        ServerAutoJoin.instance ??= new ServerAutoJoin();
        return ServerAutoJoin.instance;
    }

    public start(client: MatrixClient): void {
        this.stop();
        if (!serversEnabled()) return;
        this.client = client;
        client.on(ClientEvent.Sync, this.onSync);
        client.on(RoomEvent.MyMembership, this.onMyMembership);
        client.on(RoomStateEvent.Events, this.onStateEvent);
    }

    public stop(): void {
        this.client?.off(ClientEvent.Sync, this.onSync);
        this.client?.off(RoomEvent.MyMembership, this.onMyMembership);
        this.client?.off(RoomStateEvent.Events, this.onStateEvent);
        this.client = undefined;
        this.tried.clear();
    }

    private onSync = (state: SyncState, prevState: SyncState | null): void => {
        // Catch up once per start, for servers joined on another device or while this one was closed
        if (state !== SyncState.Prepared || prevState !== null) return;
        for (const room of this.client?.getRooms() ?? []) {
            this.joinChannels(room);
            this.repairChannels(room);
        }
    };

    /**
     * Bring the channels' power levels in line with the server's, in case a roles change was cut off before every
     * channel was updated. Only someone who manages roles does this; it changes nothing when the channels match.
     */
    private repairChannels(server: Room): void {
        const client = this.client;
        if (!client || !isBabacomServer(server) || server.getMyMembership() !== KnownMembership.Join) return;
        const levels =
            server.currentState
                .getStateEvents(EventType.RoomPowerLevels, "")
                ?.getContent<RoomPowerLevelsEventContent>() ?? {};
        const ledger = readLedger(levels);
        const myLevel = ledger.users[client.getSafeUserId()] ?? 0;
        if (!ledger.initialised || !holds(ledger.permissions, "manage_roles", myLevel)) return;
        syncServerChannels(client, server, levels).catch((error) => {
            logger.info(`Could not check the channels of server ${server.roomId}`, error);
        });
    }

    private onMyMembership = (room: Room, membership: string): void => {
        if (membership === KnownMembership.Join) this.joinChannels(room);
    };

    private onStateEvent = (event: MatrixEvent): void => {
        const type = event.getType();
        if (type !== EventType.SpaceChild && type !== SERVER_EVENT_TYPE) return;
        this.joinChannels(this.client?.getRoom(event.getRoomId()));
    };

    private joinChannels(server: Room | null | undefined): void {
        const client = this.client;
        if (!client || !isBabacomServer(server) || server.getMyMembership() !== KnownMembership.Join) return;

        for (const child of server.currentState.getStateEvents(EventType.SpaceChild)) {
            const channelId = child.getStateKey();
            const via: unknown = child.getContent().via;
            // A child event without servers to join through has been removed from the server
            if (!channelId || !Array.isArray(via) || via.length === 0 || this.tried.has(channelId)) continue;

            const membership = client.getRoom(channelId)?.getMyMembership();
            if (membership === KnownMembership.Join || membership === KnownMembership.Ban) continue;

            this.tried.add(channelId);
            client.joinRoom(channelId, { viaServers: via as string[] }).catch((error) => {
                logger.info(`Could not join channel ${channelId} of server ${server.roomId}`, error);
            });
        }
    }
}
