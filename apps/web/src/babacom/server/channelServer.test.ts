/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

// @vitest-environment happy-dom

import { describe, it, expect, beforeEach } from "vitest";
import { EventType, type MatrixClient, type Room } from "matrix-js-sdk/src/matrix";

import SdkConfig from "../../SdkConfig";
import { getChannelServer } from "./channelServer";
import { SERVER_EVENT_TYPE } from "./serverEvents";

const channel = (roomId: string, parentIds: string[]): Room =>
    ({
        roomId,
        currentState: {
            getStateEvents: (type: string) =>
                type === EventType.SpaceParent ? parentIds.map((id) => ({ getStateKey: () => id })) : [],
        },
    }) as unknown as Room;

const space = (roomId: string, isServer: boolean): Room =>
    ({
        roomId,
        isSpaceRoom: () => true,
        currentState: { getStateEvents: (type: string) => (type === SERVER_EVENT_TYPE && isServer ? {} : null) },
    }) as unknown as Room;

describe("getChannelServer", () => {
    const rooms = new Map([
        ["!plain", space("!plain", false)],
        ["!server", space("!server", true)],
        ["!loading", channel("!loading", ["!server"])],
    ]);
    const client = { getRoom: (id: string) => rooms.get(id) ?? null } as unknown as MatrixClient;
    const parents = {
        getKnownParents: (id: string) => new Set(id === "!channel" ? ["!plain", "!server"] : ["!plain"]),
    };

    beforeEach(() => SdkConfig.put({ babacom: { servers: true } }));

    it("finds the server among the room's parent spaces", () => {
        expect(getChannelServer(client, "!channel", parents)?.roomId).toBe("!server");
    });

    it("finds the server from the channel's own parent event before the space store knows it", () => {
        expect(getChannelServer(client, "!loading", parents)?.roomId).toBe("!server");
    });

    it("is null for a room in no server, or when servers are off", () => {
        expect(getChannelServer(client, "!other", parents)).toBeNull();
        SdkConfig.put({ babacom: { servers: false } });
        expect(getChannelServer(client, "!channel", parents)).toBeNull();
    });
});
