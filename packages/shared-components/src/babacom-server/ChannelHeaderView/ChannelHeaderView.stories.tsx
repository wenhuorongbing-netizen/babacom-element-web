/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React from "react";
import { type Meta, type StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

import { ChannelHeaderView, type ChannelHeaderViewSnapshot } from "./ChannelHeaderView";
import { useMockedViewModel } from "../../core/viewmodel";

const actions = {
    openChannelInfo: fn(),
    toggleThreads: fn(),
    togglePins: fn(),
    toggleMemberList: fn(),
    search: fn(),
};

const Wrapper = (state: ChannelHeaderViewSnapshot) => (
    <div style={{ width: 720 }}>
        <ChannelHeaderView vm={useMockedViewModel(state, actions)} />
    </div>
);

const meta = {
    title: "BabaCom/ChannelHeaderView",
    component: Wrapper,
    args: {
        name: "general",
        kind: "text",
        topic: "Plans for Friday night, links and screenshots",
        openPanel: "members",
    },
} satisfies Meta<typeof Wrapper>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const NoTopic: Story = { args: { topic: null, openPanel: null } };

export const VoiceChannel: Story = { args: { name: "Voice", kind: "voice", topic: null, openPanel: "threads" } };

export const LongTopic: Story = {
    args: {
        name: "looking-for-group-and-other-long-names",
        topic: "Post what you want to play and when; we sort out teams in the voice channel before every match night",
    },
};
