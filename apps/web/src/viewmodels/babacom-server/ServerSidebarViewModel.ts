/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import {
    BaseViewModel,
    type ServerSidebarCategory,
    type ServerSidebarParticipant,
    type ServerSidebarViewModel as ServerSidebarViewModelContract,
    type ServerSidebarViewSnapshot,
} from "@element-hq/web-shared-components";
import {
    type MatrixClient,
    type Room,
    ClientEvent,
    EventType,
    RoomEvent,
    RoomStateEvent,
} from "matrix-js-sdk/src/matrix";

import { type ServerChannel, getServerChannels } from "../../babacom/server/serverChannels";
import { type Call, CallEvent } from "../../models/Call";
import { CallStore, CallStoreEvent } from "../../stores/CallStore";
import { RoomNotificationStateStore } from "../../stores/notifications/RoomNotificationStateStore";
import { type RoomViewStore } from "../../stores/RoomViewStore";
import { OwnProfileStore } from "../../stores/OwnProfileStore";
import { UPDATE_EVENT } from "../../stores/AsyncStore";
import { RoomNotificationWatcher } from "./RoomNotificationWatcher";
import { badgeFields, roomBadge } from "./roomBadge";
import { ownSidebarUser, thumbnailFromMxc } from "./sidebarProfile";

/** Where the sidebar sends people; the real app opens dialogs and rooms, tests record the calls. */
export interface ServerSidebarNavigation {
    openRoom: (roomId: string) => void;
    createChannel: (space: Room, categoryId: string | null) => void;
    createCategory: (space: Room) => void;
    invite: (space: Room) => void;
    openServerSettings: (space: Room) => void;
    leaveServer: (space: Room) => void;
    openUserSettings: () => void;
}

/** Remembers which categories each person collapsed, per server, as Discord does. */
export interface CollapsedCategoriesStorage {
    get: (spaceId: string) => string[];
    set: (spaceId: string, categoryIds: string[]) => void;
}

interface Props {
    client: MatrixClient;
    space: Room;
    roomViewStore: RoomViewStore;
    navigation: ServerSidebarNavigation;
    collapsedStorage?: CollapsedCategoriesStorage;
}

const AVATAR_PX = 24;
const USER_AVATAR_PX = 32;

/** Keeps the collapsed categories in local storage, which survives reloads on this device. */
export const localCollapsedStorage: CollapsedCategoriesStorage = {
    get: (spaceId) => {
        try {
            const value = JSON.parse(localStorage.getItem(`babacom.collapsedCategories.${spaceId}`) ?? "[]");
            return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
        } catch {
            return [];
        }
    },
    set: (spaceId, categoryIds) => {
        localStorage.setItem(`babacom.collapsedCategories.${spaceId}`, JSON.stringify(categoryIds));
    },
};

/**
 * Drives a BabaCom server's channel sidebar: the categories and channels, which one is open, what is unread, who is
 * in each voice channel and what the person may do. It rebuilds the list whenever any of those change.
 */
export class ServerSidebarViewModel
    extends BaseViewModel<ServerSidebarViewSnapshot, Props>
    implements ServerSidebarViewModelContract
{
    private collapsed: Set<string>;
    private notifications = new RoomNotificationWatcher(() => this.refresh());
    private watchedCalls = new Map<string, Call>();

    public constructor(props: Props) {
        const collapsedStorage = props.collapsedStorage ?? localCollapsedStorage;
        const collapsed = new Set(collapsedStorage.get(props.space.roomId));
        super(props, ServerSidebarViewModel.buildSnapshot(props, collapsed, []));
        this.collapsed = collapsed;

        const { client, roomViewStore } = props;
        this.disposables.trackListener(client, ClientEvent.Room, this.refresh);
        this.disposables.trackListener(client, RoomStateEvent.Events, this.refresh);
        this.disposables.trackListener(client, RoomEvent.Name, this.refresh);
        this.disposables.trackListener(client, RoomEvent.MyMembership, this.refresh);
        this.disposables.trackListener(roomViewStore, UPDATE_EVENT, this.refresh);
        this.disposables.trackListener(OwnProfileStore.instance, UPDATE_EVENT, this.refresh);
        this.disposables.trackListener(CallStore.instance, CallStoreEvent.Call, this.refresh);
        this.disposables.track(() => this.unwatchAll());
        this.refresh();
    }

    private get collapsedStorage(): CollapsedCategoriesStorage {
        return this.props.collapsedStorage ?? localCollapsedStorage;
    }

    private static buildSnapshot(
        props: Props,
        collapsed: Set<string>,
        groups: ReturnType<typeof getServerChannels>,
    ): ServerSidebarViewSnapshot {
        const { client, space, roomViewStore } = props;
        const userId = client.getSafeUserId();
        const openRoomId = roomViewStore.getRoomId();

        const categories: ServerSidebarCategory[] = groups.map((group) => ({
            id: group.id,
            name: group.name,
            collapsed: group.id !== null && collapsed.has(group.id),
            channels: group.channels.map((channel) => ServerSidebarViewModel.channelRow(channel, openRoomId)),
        }));

        return {
            serverName: space.name,
            categories,
            canManageChannels: space.currentState.maySendStateEvent(EventType.SpaceChild, userId),
            canInvite: space.canInvite(userId),
            user: ownSidebarUser(client, USER_AVATAR_PX),
        };
    }

    private static channelRow(
        { room, kind }: ServerChannel,
        openRoomId: string | null,
    ): ServerSidebarCategory["channels"][number] {
        const notification = RoomNotificationStateStore.instance.getRoomState(room);
        return {
            id: room.roomId,
            name: room.name,
            kind,
            selected: room.roomId === openRoomId,
            ...badgeFields(roomBadge(notification, false)),
            participants: kind === "voice" ? ServerSidebarViewModel.participants(room) : [],
        };
    }

    private static participants(room: Room): ServerSidebarParticipant[] {
        const call = CallStore.instance.getCall(room.roomId);
        if (!call) return [];
        return [...call.participants.keys()].map((member) => ({
            id: member.userId,
            name: member.rawDisplayName || member.userId,
            avatarUrl: thumbnailFromMxc(member.getMxcAvatarUrl(), AVATAR_PX),
        }));
    }

    /** Rebuild the list and follow the unread state and calls of the channels now in it. */
    private refresh = (): void => {
        const groups = getServerChannels(this.props.client, this.props.space);
        this.watchChannels(groups.flatMap((group) => group.channels));
        this.snapshot.set(ServerSidebarViewModel.buildSnapshot(this.props, this.collapsed, groups));
    };

    private watchChannels(channels: ServerChannel[]): void {
        this.notifications.watch(channels.map((c) => c.room));
        const roomIds = new Set(channels.map((c) => c.room.roomId));
        for (const [roomId, call] of this.watchedCalls) {
            if (!roomIds.has(roomId) || CallStore.instance.getCall(roomId) !== call) {
                call.off(CallEvent.Participants, this.refresh);
                this.watchedCalls.delete(roomId);
            }
        }
        for (const { room } of channels) {
            const call = CallStore.instance.getCall(room.roomId);
            if (call && !this.watchedCalls.has(room.roomId)) {
                call.on(CallEvent.Participants, this.refresh);
                this.watchedCalls.set(room.roomId, call);
            }
        }
    }

    private unwatchAll(): void {
        this.watchChannels([]);
    }

    public openChannel = (channelId: string): void => {
        this.props.navigation.openRoom(channelId);
    };

    public toggleCategory = (categoryId: string): void => {
        if (this.collapsed.has(categoryId)) this.collapsed.delete(categoryId);
        else this.collapsed.add(categoryId);
        this.collapsedStorage.set(this.props.space.roomId, [...this.collapsed]);
        this.snapshot.merge({
            categories: this.snapshot.current.categories.map((category) =>
                category.id === categoryId ? { ...category, collapsed: this.collapsed.has(categoryId) } : category,
            ),
        });
    };

    public createChannel = (categoryId: string | null): void => {
        this.props.navigation.createChannel(this.props.space, categoryId);
    };

    public createCategory = (): void => {
        this.props.navigation.createCategory(this.props.space);
    };

    public invite = (): void => {
        this.props.navigation.invite(this.props.space);
    };

    public openServerSettings = (): void => {
        this.props.navigation.openServerSettings(this.props.space);
    };

    public leaveServer = (): void => {
        this.props.navigation.leaveServer(this.props.space);
    };

    public openUserSettings = (): void => {
        this.props.navigation.openUserSettings();
    };
}
