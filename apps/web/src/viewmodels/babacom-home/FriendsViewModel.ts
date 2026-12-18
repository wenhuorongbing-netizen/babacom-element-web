/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import {
    BaseViewModel,
    type FriendsPerson,
    type FriendsTab,
    type FriendsViewModel as FriendsViewModelContract,
    type FriendsViewSnapshot,
} from "@element-hq/web-shared-components";
import {
    type MatrixClient,
    ClientEvent,
    MatrixError,
    RoomEvent,
    RoomStateEvent,
    UserEvent,
} from "matrix-js-sdk/src/matrix";

import { type DirectMessageLookup, type FriendEntry, getFriends, toHomePresence } from "../../babacom/home/friends";
import { mediaFromMxc } from "../../customisations/Media";

/** What the friends page does in the app; tests record the calls. */
export interface FriendsNavigation {
    openRoom: (roomId: string) => void;
    /** Find or create the direct message with someone, inviting them; returns its room ID. */
    ensureDirectMessage: (userId: string) => Promise<string | null>;
}

interface Props {
    client: MatrixClient;
    directMessages: DirectMessageLookup;
    navigation: FriendsNavigation;
}

const AVATAR_PX = 36;
const MATRIX_ID = /^@[^:\s]+:\S+$/;

/**
 * Drives the friends page: who is on each tab, the answers to friend requests and sending a new one. BabaCom keeps
 * friendships as direct messages, so accepting a request joins one and cancelling withdraws the invite to it.
 */
export class FriendsViewModel extends BaseViewModel<FriendsViewSnapshot, Props> implements FriendsViewModelContract {
    private friends: FriendEntry[] = [];
    private busy = new Set<string>();

    public constructor(props: Props) {
        super(props, {
            tab: "online",
            people: [],
            incomingRequests: 0,
            addFriend: {
                userId: "",
                state: "idle",
                sentTo: null,
                example: `@name:${props.client.getDomain() ?? "example.org"}`,
            },
        });

        const { client } = props;
        this.disposables.trackListener(client, ClientEvent.Room, this.refresh);
        this.disposables.trackListener(client, ClientEvent.AccountData, this.refresh);
        this.disposables.trackListener(client, RoomEvent.MyMembership, this.refresh);
        this.disposables.trackListener(client, RoomStateEvent.Members, this.refresh);
        this.disposables.trackListener(client, UserEvent.Presence, this.refresh);
        this.disposables.trackListener(client, UserEvent.DisplayName, this.refresh);
        this.refresh();
    }

    private refresh = (): void => {
        this.friends = getFriends(this.props.client, this.props.directMessages);
        this.snapshot.merge({
            people: this.peopleFor(this.snapshot.current.tab),
            incomingRequests: this.friends.filter((f) => f.kind === "incoming").length,
        });
    };

    private peopleFor(tab: FriendsTab): FriendsPerson[] {
        const { client } = this.props;
        if (tab === "add") return [];
        if (tab === "blocked") return client.getIgnoredUsers().map((userId) => this.person(userId, null, null));

        const people = this.friends
            .filter((f) => (tab === "pending" ? f.kind !== "friend" : f.kind === "friend"))
            .map((f) => this.person(f.userId, f.roomId, f.kind === "friend" ? null : f.kind))
            .filter((p) => tab !== "online" || p.presence !== "offline");
        // Requests to answer come before requests waiting on the other side, then everyone by name
        const order = (p: FriendsPerson): number => (p.request === "incoming" ? 0 : 1);
        return people.sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name));
    }

    private person(userId: string, roomId: string | null, request: FriendsPerson["request"]): FriendsPerson {
        const { client } = this.props;
        const member = roomId ? client.getRoom(roomId)?.getMember(userId) : null;
        const user = client.getUser(userId);
        const mxc = member?.getMxcAvatarUrl() ?? user?.avatarUrl;
        return {
            userId,
            name: member?.rawDisplayName || user?.displayName || userId,
            avatarUrl: mxc ? (mediaFromMxc(mxc).getSquareThumbnailHttp(AVATAR_PX) ?? undefined) : undefined,
            presence: toHomePresence(user?.presence),
            request,
            busy: this.busy.has(userId),
        };
    }

    private entry(userId: string): FriendEntry | undefined {
        return this.friends.find((f) => f.userId === userId);
    }

    /** Run an answer for one person, disabling their buttons until it settles. */
    private async answer(userId: string, action: () => Promise<unknown>): Promise<void> {
        if (this.busy.has(userId)) return;
        this.busy.add(userId);
        this.refresh();
        try {
            await action();
        } finally {
            this.busy.delete(userId);
            this.refresh();
        }
    }

    public setTab = (tab: FriendsTab): void => {
        this.snapshot.merge({ tab, people: this.peopleFor(tab) });
    };

    public message = (userId: string): void => {
        const entry = this.entry(userId);
        if (entry) this.props.navigation.openRoom(entry.roomId);
    };

    public accept = (userId: string): void => {
        const entry = this.entry(userId);
        if (entry?.kind !== "incoming") return;
        void this.answer(userId, () => this.props.client.joinRoom(entry.roomId));
    };

    public decline = (userId: string): void => {
        const entry = this.entry(userId);
        if (entry?.kind !== "incoming") return;
        void this.answer(userId, () => this.props.client.leave(entry.roomId));
    };

    public cancelRequest = (userId: string): void => {
        const entry = this.entry(userId);
        if (entry?.kind !== "outgoing") return;
        // Withdraw the invite, then leave the direct message so a new request starts afresh
        void this.answer(userId, async () => {
            await this.props.client.kick(entry.roomId, userId);
            await this.props.client.leave(entry.roomId);
        });
    };

    public unblock = (userId: string): void => {
        const { client } = this.props;
        void this.answer(userId, () => client.setIgnoredUsers(client.getIgnoredUsers().filter((id) => id !== userId)));
    };

    public setAddFriendId = (userId: string): void => {
        const { addFriend } = this.snapshot.current;
        if (addFriend.state === "sending") return;
        this.snapshot.merge({ addFriend: { ...addFriend, userId, state: "idle" } });
    };

    public sendFriendRequest = async (): Promise<void> => {
        const { addFriend } = this.snapshot.current;
        if (addFriend.state === "sending") return;
        const userId = addFriend.userId.trim();
        const setState = (state: FriendsViewSnapshot["addFriend"]["state"], sentTo: string | null = null): void => {
            this.snapshot.merge({
                addFriend: { ...this.snapshot.current.addFriend, state, sentTo, ...(sentTo ? { userId: "" } : {}) },
            });
        };

        if (!MATRIX_ID.test(userId)) return setState("invalid");
        if (userId === this.props.client.getSafeUserId()) return setState("self");
        if (this.entry(userId)) return setState("already");

        setState("sending");
        try {
            await this.props.client.getProfileInfo(userId);
        } catch (error) {
            // Some homeservers hide profiles of people who share no room; only a clear "not found" stops the request
            if (error instanceof MatrixError && error.errcode === "M_NOT_FOUND") return setState("notFound");
        }
        try {
            const roomId = await this.props.navigation.ensureDirectMessage(userId);
            setState(roomId ? "sent" : "failed", roomId ? userId : null);
        } catch {
            setState("failed");
        }
    };
}
