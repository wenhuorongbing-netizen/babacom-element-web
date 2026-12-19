/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { type MatrixClient, type Room, EventType, KnownMembership } from "matrix-js-sdk/src/matrix";
import { type RoomPowerLevelsEventContent, type StateEvents } from "matrix-js-sdk/src/types";
import { logger } from "matrix-js-sdk/src/logger";

import { MEMBER_ROLES_EVENT_TYPE, ROLES_EVENT_TYPE, memberRolesStateKey } from "./serverEvents";
import {
    channelPowerLevels,
    clampPowerLevels,
    powerLevelChangeAllowed,
    readLedger,
    samePowerLevels,
    userLevel,
} from "./serverPermissions";
import { type RolesChange, type RolesState } from "./serverRoles";

/** Thrown when Matrix would refuse a roles change because the person's own level is too low for it. */
export class RolesChangeNotAllowedError extends Error {
    public constructor() {
        super("Your roles do not allow this change");
    }
}

/** How many channels a sync updated, and how many it could not. */
export interface ChannelSyncResult {
    updated: number;
    failed: number;
}

async function sendState(
    client: MatrixClient,
    roomId: string,
    type: string,
    content: object,
    key: string,
): Promise<void> {
    // BabaCom's own state events are not in the SDK's list of known types
    await client.sendStateEvent(roomId, type as keyof StateEvents, content as never, key);
}

/** Whether Matrix lets this person make the change. Use it to turn off controls that would fail. */
export function rolesChangeAllowed(client: MatrixClient, state: RolesState, change: RolesChange): boolean {
    if (!change.powerLevels) return true;
    return powerLevelChangeAllowed(state.powerLevels, change.powerLevels, client.getSafeUserId());
}

/**
 * Write a roles change: the server's power levels first, so nothing is written when Matrix refuses them, then the
 * role list and members' roles, then every channel's power levels.
 */
export async function applyRolesChange(
    client: MatrixClient,
    space: Room,
    state: RolesState,
    change: RolesChange,
): Promise<ChannelSyncResult> {
    const levels = change.powerLevels;
    const levelsChanged = levels !== undefined && !samePowerLevels(levels, state.powerLevels);
    if (levelsChanged) {
        if (!rolesChangeAllowed(client, state, change)) throw new RolesChangeNotAllowedError();
        await sendState(client, space.roomId, EventType.RoomPowerLevels, levels, "");
    }
    if (change.roles) await sendState(client, space.roomId, ROLES_EVENT_TYPE, change.roles, "");
    for (const [userId, content] of Object.entries(change.memberRoles ?? {})) {
        await sendState(client, space.roomId, MEMBER_ROLES_EVENT_TYPE, content, memberRolesStateKey(userId));
    }
    if (!levelsChanged) return { updated: 0, failed: 0 };
    return syncServerChannels(client, space, levels);
}

/** Level Matrix requires for state events when the power levels leave it out. */
const DEFAULT_STATE_LEVEL = 50;

/** Whether this person may send power levels in a room at all. */
function mayChangePowerLevels(levels: RoomPowerLevelsEventContent, userId: string): boolean {
    const required = levels.events?.[EventType.RoomPowerLevels] ?? levels.state_default ?? DEFAULT_STATE_LEVEL;
    return userLevel(levels, userId) >= required;
}

/** The IDs of the channels listed in a server. */
function channelIds(space: Room): string[] {
    return space.currentState
        .getStateEvents(EventType.SpaceChild)
        .filter((event) => Array.isArray(event.getContent().via))
        .map((event) => event.getStateKey()!);
}

/**
 * Bring each channel's power levels in line with the server's, for every channel this person is in. Entries their
 * own level does not let them change stay as they are; someone with a higher level fixes those when they sync.
 *
 * @param serverLevels - The server's power levels, passed in when they were just sent and sync has not caught up.
 */
export async function syncServerChannels(
    client: MatrixClient,
    space: Room,
    serverLevels: RoomPowerLevelsEventContent = space.currentState
        .getStateEvents(EventType.RoomPowerLevels, "")
        ?.getContent<RoomPowerLevelsEventContent>() ?? {},
): Promise<ChannelSyncResult> {
    // An old server's levels are still Element's defaults, which say nothing about roles
    if (!readLedger(serverLevels).initialised) return { updated: 0, failed: 0 };
    const userId = client.getSafeUserId();
    const sends: Promise<void>[] = [];
    for (const roomId of channelIds(space)) {
        const room = client.getRoom(roomId);
        if (room?.getMyMembership() !== KnownMembership.Join) continue;
        const current =
            room.currentState
                .getStateEvents(EventType.RoomPowerLevels, "")
                ?.getContent<RoomPowerLevelsEventContent>() ?? {};
        if (!mayChangePowerLevels(current, userId)) continue;
        const target = clampPowerLevels(current, channelPowerLevels(current, serverLevels), userId);
        if (!samePowerLevels(target, current)) {
            sends.push(sendState(client, roomId, EventType.RoomPowerLevels, target, ""));
        }
    }
    const results = await Promise.allSettled(sends);
    const failed = results.filter((result) => result.status === "rejected");
    for (const result of failed) logger.warn("Could not update a channel's power levels", result.reason);
    return { updated: results.length - failed.length, failed: failed.length };
}
