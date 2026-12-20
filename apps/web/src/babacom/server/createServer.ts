/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import {
    type MatrixClient,
    type ICreateRoomOpts,
    EventType,
    GuestAccess,
    HistoryVisibility,
    JoinRule,
    Preset,
    RestrictedAllowType,
    RoomType,
    Visibility,
} from "matrix-js-sdk/src/matrix";
import { type RoomPowerLevelsEventContent, type SpaceChildEventContent } from "matrix-js-sdk/src/types";
import { secureRandomString } from "matrix-js-sdk/src/randomstring";

import { ElementCallMemberEventType } from "../../call-types";
import { DEFAULT_EVENTS_POWER_LEVEL } from "../../createRoom";
import {
    type CategoriesEventContent,
    type ChannelEventContent,
    type ChannelKind,
    type ServerCategory,
    type ServerEventContent,
    CATEGORIES_EVENT_TYPE,
    CHANNEL_EVENT_TYPE,
    CHILD_CATEGORY_FIELD,
    SERVER_EVENT_TYPE,
    SERVER_ROOM_VERSION,
} from "./serverEvents";
import {
    DEFAULT_PERMISSION_LEVELS,
    OWNER_LEVEL,
    channelPowerLevels,
    readLedger,
    serverPowerLevels,
    userLevel,
} from "./serverPermissions";

/** The names given to what a new server starts with, already translated. */
export interface StarterNames {
    textCategory: string;
    voiceCategory: string;
    textChannel: string;
    voiceChannel: string;
}

/** What {@link createServer} made. */
export interface CreatedServer {
    spaceId: string;
    /** The starter text channel, which the creator lands in. */
    textChannelId: string;
    voiceChannelId: string;
}

/** Position given to a channel that is alone in its category, leaving room before and after it. */
const FIRST_CHANNEL_ORDER = "m";

/**
 * Create a BabaCom server: a space marked as a server, with a text and a voice category holding one channel each.
 *
 * Anyone with the link can join the server; it is not listed in any directory. Channels can be joined by anyone in
 * the server, keep their history readable to new members and are not encrypted, as on Discord.
 *
 * @param client - The creator's client.
 * @param name - The server name.
 * @param names - Translated names of the starter categories and channels.
 * @param avatar - An optional server icon to upload.
 */
export async function createServer(
    client: MatrixClient,
    name: string,
    names: StarterNames,
    avatar?: File,
): Promise<CreatedServer> {
    const textCategory: ServerCategory = { id: secureRandomString(8), name: names.textCategory };
    const voiceCategory: ServerCategory = { id: secureRandomString(8), name: names.voiceCategory };

    const initialState: ICreateRoomOpts["initial_state"] = [
        { type: SERVER_EVENT_TYPE, state_key: "", content: { version: 1 } satisfies ServerEventContent },
        {
            type: CATEGORIES_EVENT_TYPE,
            state_key: "",
            content: { categories: [textCategory, voiceCategory] } satisfies CategoriesEventContent,
        },
        {
            type: EventType.RoomHistoryVisibility,
            state_key: "",
            content: { history_visibility: HistoryVisibility.WorldReadable },
        },
    ];
    if (avatar) {
        const { content_uri: url } = await client.uploadContent(avatar);
        initialState.push({ type: EventType.RoomAvatar, state_key: "", content: { url } });
    }

    // The owner alone at first, with the default permissions for everyone else
    const serverLevels = serverPowerLevels(
        {},
        { users: { [client.getSafeUserId()]: OWNER_LEVEL }, permissions: DEFAULT_PERMISSION_LEVELS, initialised: true },
    );
    const { room_id: spaceId } = await client.createRoom({
        name: name.trim(),
        preset: Preset.PublicChat,
        // Joinable by link, but kept out of the server directory
        visibility: Visibility.Private,
        room_version: SERVER_ROOM_VERSION,
        creation_content: { type: RoomType.Space },
        power_level_content_override: serverLevels,
        initial_state: initialState,
    });

    const textChannelId = await createChannel(client, spaceId, names.textChannel, "text", textCategory.id, {
        serverLevels,
    });
    const voiceChannelId = await createChannel(client, spaceId, names.voiceChannel, "voice", voiceCategory.id, {
        serverLevels,
    });
    return { spaceId, textChannelId, voiceChannelId };
}

/** Optional settings of {@link createChannel}. */
export interface CreateChannelOptions {
    /** Where the channel goes in its category. */
    order?: string;
    /** The server's power levels, when the server was just created and sync has not caught up. */
    serverLevels?: RoomPowerLevelsEventContent;
}

/**
 * Create a channel in a server and list it in the given category. The channel takes its power levels from the
 * server's roles; whoever creates it ends up at their level in the server, not as the channel's owner.
 *
 * @returns The new channel's room ID.
 */
export async function createChannel(
    client: MatrixClient,
    spaceId: string,
    name: string,
    kind: ChannelKind,
    categoryId: string,
    { order = FIRST_CHANNEL_ORDER, serverLevels }: CreateChannelOptions = {},
): Promise<string> {
    const via = [client.getDomain()!];
    const userId = client.getSafeUserId();
    const server =
        serverLevels ??
        client
            .getRoom(spaceId)
            ?.currentState.getStateEvents(EventType.RoomPowerLevels, "")
            ?.getContent<RoomPowerLevelsEventContent>() ??
        {};
    const base: RoomPowerLevelsEventContent = {
        // Anyone in the channel can join its call
        events: { ...DEFAULT_EVENTS_POWER_LEVEL, [ElementCallMemberEventType.name]: 0 },
    };
    const withRoles = readLedger(server).initialised;
    let levels = withRoles ? channelPowerLevels(base, server) : base;
    // The creator needs the top level while the room is set up
    const creatorLevels = withRoles ? { ...levels, users: { ...levels.users, [userId]: OWNER_LEVEL } } : levels;

    const { room_id: roomId } = await client.createRoom({
        name: name.trim(),
        preset: Preset.PrivateChat,
        visibility: Visibility.Private,
        room_version: SERVER_ROOM_VERSION,
        power_level_content_override: creatorLevels,
        initial_state: [
            { type: EventType.SpaceParent, state_key: spaceId, content: { via, canonical: true } },
            {
                type: EventType.RoomJoinRules,
                state_key: "",
                content: {
                    join_rule: JoinRule.Restricted,
                    allow: [{ type: RestrictedAllowType.RoomMembership, room_id: spaceId }],
                },
            },
            { type: EventType.RoomGuestAccess, state_key: "", content: { guest_access: GuestAccess.Forbidden } },
            { type: CHANNEL_EVENT_TYPE, state_key: "", content: { kind } satisfies ChannelEventContent },
        ],
    });
    // The category field is BabaCom's own addition to the child event
    const child = { via, suggested: true, order, [CHILD_CATEGORY_FIELD]: categoryId } as SpaceChildEventContent;
    await client.sendStateEvent(spaceId, EventType.SpaceChild, child, roomId);
    if (withRoles && userLevel(server, userId) < OWNER_LEVEL) {
        // Step down to the creator's level in the server now the room is ready
        levels = channelPowerLevels(creatorLevels, server);
        await client.sendStateEvent(roomId, EventType.RoomPowerLevels, levels, "");
    }
    return roomId;
}
