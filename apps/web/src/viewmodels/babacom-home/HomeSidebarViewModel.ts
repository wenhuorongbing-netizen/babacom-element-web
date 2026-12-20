/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import {
    BaseViewModel,
    type HomeConversation,
    type HomeSidebarViewModel as HomeSidebarViewModelContract,
    type HomeSidebarViewSnapshot,
} from "@element-hq/web-shared-components";
import {
    type MatrixClient,
    type Room,
    ClientEvent,
    KnownMembership,
    RoomEvent,
    RoomStateEvent,
    UserEvent,
} from "matrix-js-sdk/src/matrix";

import { type DirectMessageLookup, getFriends, toHomePresence } from "../../babacom/home/friends";
import { getHomeConversations } from "../../babacom/home/homeConversations";
import { RoomNotificationStateStore } from "../../stores/notifications/RoomNotificationStateStore";
import { type RoomViewStore } from "../../stores/RoomViewStore";
import { OwnProfileStore } from "../../stores/OwnProfileStore";
import { UPDATE_EVENT } from "../../stores/AsyncStore";
import { MetaSpace } from "../../stores/spaces";
import type SpaceStoreClass from "../../stores/spaces/SpaceStore";
import { RoomNotificationWatcher } from "../babacom-server/RoomNotificationWatcher";
import { badgeFields, roomBadge } from "../babacom-server/roomBadge";
import { ownSidebarUser, thumbnailFromMxc } from "../babacom-server/sidebarProfile";

/** Where the home sidebar sends people; the real app opens rooms and dialogs, tests record the calls. */
export interface HomeSidebarNavigation {
    openRoom: (roomId: string) => void;
    openHome: () => void;
    startDirectMessage: () => void;
    search: () => void;
    openUserSettings: () => void;
}

/** The space store, which knows the rooms of home and announces changes to them. */
export type HomeSpaces = SpaceStoreClass;

interface Props {
    client: MatrixClient;
    roomViewStore: RoomViewStore;
    spaces: HomeSpaces;
    directMessages: DirectMessageLookup;
    navigation: HomeSidebarNavigation;
}

const AVATAR_PX = 32;

/**
 * Drives the home sidebar: the direct messages and group chats outside any server, which one is open, what is
 * unread, who is around, and how many friend requests are waiting.
 */
export class HomeSidebarViewModel
    extends BaseViewModel<HomeSidebarViewSnapshot, Props>
    implements HomeSidebarViewModelContract
{
    private notifications = new RoomNotificationWatcher(() => this.refresh());

    public constructor(props: Props) {
        super(props, HomeSidebarViewModel.buildSnapshot(props, []));

        const { client, roomViewStore, spaces } = props;
        this.disposables.trackListener(client, ClientEvent.Room, this.refresh);
        this.disposables.trackListener(client, ClientEvent.AccountData, this.refresh);
        this.disposables.trackListener(client, RoomEvent.MyMembership, this.refresh);
        this.disposables.trackListener(client, RoomEvent.Name, this.refresh);
        this.disposables.trackListener(client, RoomEvent.Timeline, this.refresh);
        this.disposables.trackListener(client, RoomStateEvent.Members, this.refresh);
        this.disposables.trackListener(client, UserEvent.Presence, this.refresh);
        this.disposables.trackListener(roomViewStore, UPDATE_EVENT, this.refresh);
        this.disposables.trackListener(spaces, MetaSpace.Home, this.refresh);
        this.disposables.trackListener(OwnProfileStore.instance, UPDATE_EVENT, this.refresh);
        this.disposables.track(() => this.notifications.dispose());
        this.refresh();
    }

    private static homeRooms({ client, spaces }: Props): Room[] {
        return getHomeConversations(client, { getHomeRoomIds: () => spaces.getSpaceFilteredRoomIds(MetaSpace.Home) });
    }

    private static buildSnapshot(props: Props, rooms: Room[]): HomeSidebarViewSnapshot {
        const { client, roomViewStore, directMessages } = props;
        const openRoomId = roomViewStore.getRoomId();

        return {
            friendsSelected: openRoomId === null,
            incomingRequests: getFriends(client, directMessages).filter((f) => f.kind === "incoming").length,
            conversations: rooms.map((room) => HomeSidebarViewModel.conversation(props, room, openRoomId)),
            user: ownSidebarUser(client, AVATAR_PX),
        };
    }

    private static conversation(
        { client, directMessages }: Props,
        room: Room,
        openRoomId: string | null,
    ): HomeConversation {
        const notification = RoomNotificationStateStore.instance.getRoomState(room);
        const dmUserId = directMessages.getUserIdForRoomId(room.roomId);
        const mxc = dmUserId ? room.getMember(dmUserId)?.getMxcAvatarUrl() : room.getMxcAvatarUrl();
        return {
            id: room.roomId,
            name: room.name,
            avatarUrl: thumbnailFromMxc(mxc, AVATAR_PX),
            dm: dmUserId ? { userId: dmUserId, presence: toHomePresence(client.getUser(dmUserId)?.presence) } : null,
            memberCount: room.getJoinedMemberCount(),
            invited: room.getMyMembership() === KnownMembership.Invite,
            selected: room.roomId === openRoomId,
            ...badgeFields(roomBadge(notification, dmUserId !== undefined && dmUserId !== null)),
        };
    }

    /** Rebuild the list and follow the unread state of the conversations now in it. */
    private refresh = (): void => {
        const rooms = HomeSidebarViewModel.homeRooms(this.props);
        this.notifications.watch(rooms);
        this.snapshot.set(HomeSidebarViewModel.buildSnapshot(this.props, rooms));
    };

    public openFriends = (): void => {
        this.props.navigation.openHome();
    };

    public openConversation = (roomId: string): void => {
        this.props.navigation.openRoom(roomId);
    };

    public startConversation = (): void => {
        this.props.navigation.startDirectMessage();
    };

    public search = (): void => {
        this.props.navigation.search();
    };

    public openUserSettings = (): void => {
        this.props.navigation.openUserSettings();
    };
}
