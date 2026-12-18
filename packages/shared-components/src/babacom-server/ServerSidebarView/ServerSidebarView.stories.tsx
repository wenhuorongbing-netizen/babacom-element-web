/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React from "react";
import { type Meta, type StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

import { ServerSidebarView, type ServerSidebarViewSnapshot } from "./ServerSidebarView";
import { useMockedViewModel } from "../../core/viewmodel";

const actions = {
    openChannel: fn(),
    toggleCategory: fn(),
    createChannel: fn(),
    createCategory: fn(),
    invite: fn(),
    openServerSettings: fn(),
    leaveServer: fn(),
    openUserSettings: fn(),
};

const Wrapper = (state: ServerSidebarViewSnapshot) => (
    <div style={{ width: 240, height: 560 }}>
        <ServerSidebarView vm={useMockedViewModel(state, actions)} />
    </div>
);

const text = (
    id: string,
    name: string,
    extra: Partial<ServerSidebarViewSnapshot["categories"][0]["channels"][0]> = {},
) => ({
    id,
    name,
    kind: "text" as const,
    selected: false,
    unread: false,
    mentions: 0,
    participants: [],
    ...extra,
});

const meta = {
    title: "BabaCom/ServerSidebarView",
    component: Wrapper,
    args: {
        serverName: "Game night",
        canManageChannels: true,
        canInvite: true,
        user: { id: "@alice:example.org", name: "Alice" },
        categories: [
            {
                id: "text",
                name: "Text channels",
                collapsed: false,
                channels: [
                    text("!general", "general", { selected: true }),
                    text("!lfg", "looking-for-group", { unread: true }),
                    text("!clips", "clips", { unread: true, mentions: 2 }),
                ],
            },
            {
                id: "voice",
                name: "Voice channels",
                collapsed: false,
                channels: [
                    {
                        ...text("!voice", "Voice"),
                        kind: "voice" as const,
                        participants: [
                            { id: "@bob:example.org", name: "Bob" },
                            { id: "@carol:example.org", name: "Carol" },
                        ],
                    },
                    { ...text("!afk", "AFK"), kind: "voice" as const },
                ],
            },
        ],
    },
} satisfies Meta<typeof Wrapper>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** A collapsed category keeps only the open channel and the unread ones. */
export const CollapsedCategory: Story = {
    args: {
        categories: meta.args.categories.map((c) => (c.id === "text" ? { ...c, collapsed: true } : c)),
    },
};

/** A member who cannot manage channels gets no add buttons. */
export const Member: Story = { args: { canManageChannels: false, canInvite: false } };

/** A long server name and channel name end in an ellipsis. */
export const LongNames: Story = {
    args: {
        serverName: "The extremely long name of a gaming server",
        categories: [
            {
                id: "text",
                name: "A category with a very long name indeed",
                collapsed: false,
                channels: [text("!long", "a-channel-name-that-does-not-fit-in-the-sidebar", { selected: true })],
            },
        ],
    },
};
