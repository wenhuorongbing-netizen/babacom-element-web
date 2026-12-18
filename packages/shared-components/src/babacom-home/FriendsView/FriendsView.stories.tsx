/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React from "react";
import { type Meta, type StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

import { FriendsView, type FriendsViewSnapshot } from "./FriendsView";
import { useMockedViewModel } from "../../core/viewmodel";

const actions = {
    setTab: fn(),
    message: fn(),
    accept: fn(),
    decline: fn(),
    cancelRequest: fn(),
    unblock: fn(),
    setAddFriendId: fn(),
    sendFriendRequest: fn(),
};

const Wrapper = (state: FriendsViewSnapshot) => (
    <div style={{ width: "100%", maxWidth: 760, height: 480, display: "flex" }}>
        <FriendsView vm={useMockedViewModel(state, actions)} />
    </div>
);

const base = { request: null, busy: false } as const;
const addFriend = { userId: "", state: "idle", sentTo: null, example: "@name:example.org" } as const;

const meta = {
    title: "BabaCom/FriendsView",
    component: Wrapper,
    args: {
        tab: "online",
        incomingRequests: 1,
        people: [
            { ...base, userId: "@ann:example.org", name: "Ann", presence: "online" },
            { ...base, userId: "@bob:example.org", name: "Bob", presence: "idle" },
        ],
        addFriend,
    },
} satisfies Meta<typeof Wrapper>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Online: Story = {};

export const Pending: Story = {
    args: {
        tab: "pending",
        people: [
            { userId: "@cat:example.org", name: "Cat", presence: "online", request: "incoming", busy: false },
            { userId: "@dan:example.org", name: "Dan", presence: "offline", request: "outgoing", busy: false },
        ],
    },
};

export const Blocked: Story = {
    args: {
        tab: "blocked",
        incomingRequests: 0,
        people: [{ ...base, userId: "@eve:example.org", name: "Eve", presence: "offline" }],
    },
};

export const Empty: Story = { args: { tab: "all", incomingRequests: 0, people: [] } };

export const AddFriend: Story = { args: { tab: "add", people: [] } };

export const AddFriendSent: Story = {
    args: { tab: "add", people: [], addFriend: { ...addFriend, state: "sent", sentTo: "@bob:example.org" } },
};

export const AddFriendNotFound: Story = {
    args: { tab: "add", people: [], addFriend: { ...addFriend, userId: "@nobody:example.org", state: "notFound" } },
};
