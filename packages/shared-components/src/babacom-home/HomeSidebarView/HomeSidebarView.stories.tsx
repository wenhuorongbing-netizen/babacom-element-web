/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React from "react";
import { type Meta, type StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

import { HomeSidebarView, type HomeSidebarViewSnapshot } from "./HomeSidebarView";
import { useMockedViewModel } from "../../core/viewmodel";

const actions = {
    openFriends: fn(),
    openConversation: fn(),
    startConversation: fn(),
    search: fn(),
    openUserSettings: fn(),
};

const Wrapper = (state: HomeSidebarViewSnapshot) => (
    <div style={{ width: 240, height: 560 }}>
        <HomeSidebarView vm={useMockedViewModel(state, actions)} />
    </div>
);

const base = { memberCount: 2, invited: false, selected: false, unread: false, mentions: 0 };

const meta = {
    title: "BabaCom/HomeSidebarView",
    component: Wrapper,
    args: {
        friendsSelected: true,
        incomingRequests: 1,
        conversations: [
            {
                ...base,
                id: "!ann",
                name: "Ann",
                dm: { userId: "@ann:example.org", presence: "online" },
                unread: true,
                mentions: 2,
            },
            { ...base, id: "!bob", name: "Bob", dm: { userId: "@bob:example.org", presence: "idle" } },
            { ...base, id: "!crew", name: "Raid crew", dm: null, memberCount: 4 },
            { ...base, id: "!cat", name: "Cat", dm: { userId: "@cat:example.org", presence: "offline" } },
        ],
        user: { id: "@alice:example.org", name: "Alice" },
    },
} satisfies Meta<typeof Wrapper>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const ConversationOpen: Story = {
    args: {
        friendsSelected: false,
        incomingRequests: 0,
        conversations: [
            {
                ...base,
                id: "!ann",
                name: "Ann",
                dm: { userId: "@ann:example.org", presence: "online" },
                selected: true,
            },
            { ...base, id: "!party", name: "Party planning", dm: null, invited: true },
        ],
    },
};

export const Empty: Story = { args: { incomingRequests: 0, conversations: [] } };
