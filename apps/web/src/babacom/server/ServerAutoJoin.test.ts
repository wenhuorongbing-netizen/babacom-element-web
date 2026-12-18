/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

// @vitest-environment happy-dom

import { EventEmitter } from "node:events";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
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
import { KnownMembership } from "matrix-js-sdk/src/types";

import SdkConfig from "../../SdkConfig";
import { ServerAutoJoin } from "./ServerAutoJoin";
import { SERVER_EVENT_TYPE } from "./serverEvents";

function stateEvent(type: string, stateKey: string, content: object, roomId = "!server:example.org"): MatrixEvent {
    return {
        getType: () => type,
        getStateKey: () => stateKey,
        getContent: () => content,
        getRoomId: () => roomId,
    } as unknown as MatrixEvent;
}

function room(roomId: string, membership: string, { isServer = false, children = [] as MatrixEvent[] } = {}): Room {
    return {
        roomId,
        isSpaceRoom: () => isServer,
        getMyMembership: () => membership,
        currentState: {
            getStateEvents: (type: string, stateKey?: string) => {
                if (type === EventType.SpaceChild) return children;
                if (type === SERVER_EVENT_TYPE && stateKey === "" && isServer) return stateEvent(type, "", {});
                return stateKey === undefined ? [] : null;
            },
        },
    } as unknown as Room;
}

const child = (roomId: string, via: string[] = ["example.org"]): MatrixEvent =>
    stateEvent(EventType.SpaceChild, roomId, { via });

describe("ServerAutoJoin", () => {
    let client: MatrixClient & EventEmitter;
    let rooms: Map<string, Room>;
    let autoJoin: ServerAutoJoin;

    beforeEach(() => {
        SdkConfig.put({ babacom: { servers: true } });
        rooms = new Map();
        client = Object.assign(new EventEmitter(), {
            getRooms: () => [...rooms.values()],
            getRoom: (roomId: string) => rooms.get(roomId) ?? null,
            joinRoom: vi.fn(async () => ({})),
        }) as unknown as MatrixClient & EventEmitter;
        autoJoin = new ServerAutoJoin();
    });

    afterEach(() => {
        autoJoin.stop();
        SdkConfig.reset();
    });

    const addServer = (membership: string, children: MatrixEvent[], isServer = true): Room => {
        const server = room("!server:example.org", membership, { isServer, children });
        rooms.set(server.roomId, server);
        return server;
    };

    it("joins every channel of a server the user just joined", () => {
        autoJoin.start(client);
        const server = addServer(KnownMembership.Join, [child("!general:example.org"), child("!voice:example.org")]);
        client.emit(RoomEvent.MyMembership, server, KnownMembership.Join);

        expect(client.joinRoom).toHaveBeenCalledWith("!general:example.org", { viaServers: ["example.org"] });
        expect(client.joinRoom).toHaveBeenCalledWith("!voice:example.org", { viaServers: ["example.org"] });
    });

    it("skips channels the user is in or banned from, and removed channels", () => {
        rooms.set("!in:example.org", room("!in:example.org", KnownMembership.Join));
        rooms.set("!banned:example.org", room("!banned:example.org", KnownMembership.Ban));
        autoJoin.start(client);
        const server = addServer(KnownMembership.Join, [
            child("!in:example.org"),
            child("!banned:example.org"),
            child("!removed:example.org", []),
            child("!invited:example.org"),
        ]);
        client.emit(RoomEvent.MyMembership, server, KnownMembership.Join);

        expect(client.joinRoom).toHaveBeenCalledTimes(1);
        expect(client.joinRoom).toHaveBeenCalledWith("!invited:example.org", { viaServers: ["example.org"] });
    });

    it("joins a channel added to a server the user is in, once", () => {
        const children: MatrixEvent[] = [];
        const server = addServer(KnownMembership.Join, children);
        autoJoin.start(client);

        children.push(child("!new:example.org"));
        client.emit(RoomStateEvent.Events, stateEvent(EventType.SpaceChild, "!new:example.org", { via: ["x"] }));
        client.emit(RoomStateEvent.Events, stateEvent(EventType.SpaceChild, "!new:example.org", { via: ["x"] }));
        client.emit(RoomEvent.MyMembership, server, KnownMembership.Join);

        expect(client.joinRoom).toHaveBeenCalledTimes(1);
    });

    it("catches up on the first sync only", () => {
        addServer(KnownMembership.Join, [child("!general:example.org")]);
        autoJoin.start(client);
        client.emit(ClientEvent.Sync, SyncState.Syncing, SyncState.Prepared);
        expect(client.joinRoom).not.toHaveBeenCalled();
        client.emit(ClientEvent.Sync, SyncState.Prepared, null);
        expect(client.joinRoom).toHaveBeenCalledWith("!general:example.org", { viaServers: ["example.org"] });
    });

    it("leaves ordinary spaces and servers the user has not joined alone", () => {
        autoJoin.start(client);
        const space = addServer(KnownMembership.Join, [child("!room:example.org")], false);
        client.emit(RoomEvent.MyMembership, space, KnownMembership.Join);
        const invited = addServer(KnownMembership.Invite, [child("!room:example.org")]);
        client.emit(RoomEvent.MyMembership, invited, KnownMembership.Invite);
        expect(client.joinRoom).not.toHaveBeenCalled();
    });

    it("does nothing when BabaCom servers are off", () => {
        SdkConfig.put({ babacom: {} });
        autoJoin.start(client);
        const server = addServer(KnownMembership.Join, [child("!general:example.org")]);
        client.emit(RoomEvent.MyMembership, server, KnownMembership.Join);
        expect(client.joinRoom).not.toHaveBeenCalled();
    });

    it("stops listening when stopped", () => {
        autoJoin.start(client);
        autoJoin.stop();
        const server = addServer(KnownMembership.Join, [child("!general:example.org")]);
        client.emit(RoomEvent.MyMembership, server, KnownMembership.Join);
        expect(client.joinRoom).not.toHaveBeenCalled();
    });
});
