/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

// @vitest-environment happy-dom

import { describe, it, expect, beforeEach } from "vitest";
import { act, renderHook } from "test-utils-rtl";
import { ClientEvent, EventType, type MatrixClient, type Room, TypedEventEmitter } from "matrix-js-sdk/src/matrix";

import SdkConfig from "../../SdkConfig";
import { UPDATE_TOP_LEVEL_SPACES } from "../../stores/spaces";
import { SERVER_EVENT_TYPE } from "./serverEvents";
import { type ServerSpaces, useChannelServer } from "./useChannelServer";

const server = {
    roomId: "!server",
    isSpaceRoom: () => true,
    currentState: { getStateEvents: (type: string) => (type === SERVER_EVENT_TYPE ? {} : []) },
} as unknown as Room;

const channel = {
    roomId: "!channel",
    currentState: {
        getStateEvents: (type: string) => (type === EventType.SpaceParent ? [{ getStateKey: () => "!server" }] : []),
    },
} as unknown as Room;

/** A space store that only knows parents and emits updates. */
class FakeSpaces extends TypedEventEmitter<string, Record<string, () => void>> {
    public parents = new Set<string>();
    public getKnownParents = (): Set<string> => this.parents;
}

describe("useChannelServer", () => {
    let rooms: Map<string, Room>;
    let client: MatrixClient;
    let fakeSpaces: FakeSpaces;
    let spaces: ServerSpaces;

    beforeEach(() => {
        SdkConfig.put({ babacom: { servers: true } });
        rooms = new Map([["!channel", channel]]);
        client = Object.assign(new TypedEventEmitter(), {
            getRoom: (id: string) => rooms.get(id) ?? null,
        }) as unknown as MatrixClient;
        fakeSpaces = new FakeSpaces();
        spaces = fakeSpaces as unknown as ServerSpaces;
    });

    it("finds the server once it loads after the channel", () => {
        const { result } = renderHook(() => useChannelServer(client, "!channel", spaces));
        expect(result.current).toBeNull();

        act(() => {
            rooms.set("!server", server);
            client.emit(ClientEvent.Room, server);
        });
        expect(result.current?.roomId).toBe("!server");
    });

    it("looks again when the list of servers changes", () => {
        rooms.set("!server", server);
        const plain = { ...channel, roomId: "!plain", currentState: { getStateEvents: () => [] } } as unknown as Room;
        rooms.set("!plain", plain);
        const { result } = renderHook(() => useChannelServer(client, "!plain", spaces));
        expect(result.current).toBeNull();

        act(() => {
            fakeSpaces.parents = new Set(["!server"]);
            // The space store emits a symbol; the fake's types only list strings
            fakeSpaces.emit(UPDATE_TOP_LEVEL_SPACES as unknown as string);
        });
        expect(result.current?.roomId).toBe("!server");
    });

    it("is null without a room", () => {
        const { result } = renderHook(() => useChannelServer(client, null, spaces));
        expect(result.current).toBeNull();
    });
});
