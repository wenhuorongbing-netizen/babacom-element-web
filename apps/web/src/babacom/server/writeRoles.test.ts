/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { describe, it, expect, vi } from "vitest";
import { type MatrixClient, type Room, EventType, KnownMembership } from "matrix-js-sdk/src/matrix";
import { type RoomPowerLevelsEventContent } from "matrix-js-sdk/src/types";

import { RolesChangeNotAllowedError, applyRolesChange, rolesChangeAllowed, syncServerChannels } from "./writeRoles";
import { type RolesState, setMemberRoles, setPermission, updateRole } from "./serverRoles";
import { MEMBER_ROLES_EVENT_TYPE, ROLES_EVENT_TYPE, TAKEOVER_EVENT_TYPE, memberRolesStateKey } from "./serverEvents";
import { DEFAULT_PERMISSION_LEVELS, serverPowerLevels } from "./serverPermissions";

const OWNER = "@owner:x";
const MOD = "@mod:x";
const MEMBER = "@member:x";

const serverLevels = serverPowerLevels(
    {},
    {
        users: { [OWNER]: 100, [MOD]: 98 },
        permissions: { ...DEFAULT_PERMISSION_LEVELS, manage_roles: 98 },
        initialised: true,
    },
);

const state = (): RolesState => ({
    roles: [
        { id: "admin", name: "Admin", color: null, hoist: false },
        { id: "mod", name: "Mod", color: null, hoist: false },
        { id: "fan", name: "Fan", color: null, hoist: false },
    ],
    ledger: {
        users: { [OWNER]: 100, [MOD]: 98 },
        permissions: { ...DEFAULT_PERMISSION_LEVELS, manage_roles: 98 },
        initialised: true,
    },
    members: new Map([[MOD, ["mod"]]]),
    powerLevels: serverLevels,
});

function room(roomId: string, levels: RoomPowerLevelsEventContent, membership: string = KnownMembership.Join): Room {
    return {
        roomId,
        getMyMembership: () => membership,
        currentState: {
            getStateEvents: (type: string, key?: string) => {
                if (type === EventType.RoomPowerLevels) return { getContent: () => levels };
                if (type === EventType.SpaceChild && key === undefined) {
                    return ["!a:x", "!b:x", "!gone:x", "!left:x"].map((id) => ({
                        getStateKey: () => id,
                        getContent: () => (id === "!gone:x" ? {} : { via: ["x"] }),
                    }));
                }
                return null;
            },
        },
    } as unknown as Room;
}

function setup(userId: string, channelA: RoomPowerLevelsEventContent = { users: { [OWNER]: 100 } }) {
    const space = room("!space:x", serverLevels);
    const rooms = new Map([
        ["!space:x", space],
        ["!a:x", room("!a:x", channelA)],
        ["!b:x", room("!b:x", { users: { [OWNER]: 100 } })],
        ["!left:x", room("!left:x", {}, KnownMembership.Leave)],
    ]);
    const sendStateEvent = vi.fn().mockResolvedValue({ event_id: "$e" });
    const client = {
        getSafeUserId: () => userId,
        getRoom: (id: string) => rooms.get(id) ?? null,
        sendStateEvent,
    } as unknown as MatrixClient;
    return { client, space, sendStateEvent };
}

describe("applyRolesChange", () => {
    it("writes the power levels, then the roles, then every joined channel", async () => {
        const { client, space, sendStateEvent } = setup(OWNER);
        const change = setMemberRoles(state(), MEMBER, ["fan"]);

        const result = await applyRolesChange(client, space, state(), change);

        const calls = sendStateEvent.mock.calls.map(([roomId, type, , key]) => [roomId, type, key]);
        expect(calls).toEqual([
            ["!space:x", EventType.RoomPowerLevels, ""],
            ["!space:x", MEMBER_ROLES_EVENT_TYPE, memberRolesStateKey(MEMBER)],
            ["!a:x", EventType.RoomPowerLevels, ""],
            ["!b:x", EventType.RoomPowerLevels, ""],
        ]);
        expect(sendStateEvent.mock.calls[2][2].users).toEqual({ [OWNER]: 100, [MOD]: 98, [MEMBER]: 97 });
        expect(result).toEqual({ updated: 2, failed: 0 });
    });

    it("lets a role that holds take_over_share set the takeover level in every channel", async () => {
        const { client, space, sendStateEvent } = setup(OWNER);
        const change = setPermission(state(), "mod", "take_over_share", true);

        await applyRolesChange(client, space, state(), change);

        const channelWrites = sendStateEvent.mock.calls.filter(([roomId]) => roomId !== "!space:x");
        expect(channelWrites).toHaveLength(2);
        for (const call of channelWrites) expect(call[2].events[TAKEOVER_EVENT_TYPE]).toBe(98);
    });

    it("raises the takeover level above the role again when take_over_share is taken away", async () => {
        const { client, space, sendStateEvent } = setup(OWNER);
        const before = state();
        before.ledger.permissions = { ...before.ledger.permissions, take_over_share: 98 };
        const change = setPermission(before, "mod", "take_over_share", false);

        await applyRolesChange(client, space, before, change);

        const channelWrites = sendStateEvent.mock.calls.filter(([roomId]) => roomId !== "!space:x");
        expect(channelWrites).toHaveLength(2);
        for (const call of channelWrites) expect(call[2].events[TAKEOVER_EVENT_TYPE]).toBe(99);
    });

    it("writes only the role list when levels do not change", async () => {
        const { client, space, sendStateEvent } = setup(MOD);
        const result = await applyRolesChange(client, space, state(), updateRole(state(), "fan", { name: "Fans" }));
        expect(sendStateEvent).toHaveBeenCalledTimes(1);
        expect(sendStateEvent.mock.calls[0][1]).toBe(ROLES_EVENT_TYPE);
        expect(result).toEqual({ updated: 0, failed: 0 });
    });

    it("refuses a change above the person's own level and writes nothing", async () => {
        const { client, space, sendStateEvent } = setup(MOD);
        const change = setPermission(state(), "admin", "ban", true);
        expect(rolesChangeAllowed(client, state(), change)).toBe(false);
        await expect(applyRolesChange(client, space, state(), change)).rejects.toBeInstanceOf(
            RolesChangeNotAllowedError,
        );
        expect(sendStateEvent).not.toHaveBeenCalled();
    });

    it("lets a moderator give a role below their own", () => {
        const { client } = setup(MOD);
        expect(rolesChangeAllowed(client, state(), setMemberRoles(state(), MEMBER, ["fan"]))).toBe(true);
        expect(rolesChangeAllowed(client, state(), setMemberRoles(state(), MEMBER, ["admin"]))).toBe(false);
    });
});

describe("syncServerChannels", () => {
    it("leaves channels that already match and counts failures", async () => {
        const { client, space, sendStateEvent } = setup(OWNER);
        await syncServerChannels(client, space);
        const matched = sendStateEvent.mock.calls[0][2];
        sendStateEvent.mockClear();

        const again = setup(OWNER, matched);
        again.sendStateEvent.mockRejectedValueOnce(new Error("forbidden"));
        expect(await syncServerChannels(again.client, again.space)).toEqual({ updated: 0, failed: 1 });
        expect(again.sendStateEvent).toHaveBeenCalledTimes(1);
        expect(again.sendStateEvent.mock.calls[0][0]).toBe("!b:x");
    });

    it("changes only what the person's level allows", async () => {
        const { client, space, sendStateEvent } = setup(MOD, {
            users: { "@creator:x": 100, [MOD]: 98 },
            events: { [EventType.RoomPowerLevels]: 98 },
        });
        await syncServerChannels(client, space);
        // Channel b is skipped: the moderator has no level there yet
        expect(sendStateEvent).toHaveBeenCalledTimes(1);
        const [roomId, , levels] = sendStateEvent.mock.calls[0];
        expect(roomId).toBe("!a:x");
        // The moderator cannot lower someone at 100, or add the owner above themself
        expect(levels.users).toEqual({ "@creator:x": 100, [MOD]: 98 });
    });

    it("does nothing in a server made before roles", async () => {
        const { client, space, sendStateEvent } = setup(OWNER);
        expect(await syncServerChannels(client, space, { users: { [OWNER]: 100 } })).toEqual({ updated: 0, failed: 0 });
        expect(sendStateEvent).not.toHaveBeenCalled();
    });
});
