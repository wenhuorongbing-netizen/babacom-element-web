/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React from "react";
import { type Meta, type StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

import { CreateChannelView, type CreateChannelViewSnapshot } from "./CreateChannelView";
import { useMockedViewModel } from "../../core/viewmodel";

const actions = { setKind: fn(), setName: fn(), submit: fn(), cancel: fn() };

const Wrapper = (state: CreateChannelViewSnapshot) => (
    <div style={{ maxWidth: 480 }}>
        <CreateChannelView vm={useMockedViewModel(state, actions)} />
    </div>
);

const meta = {
    title: "BabaCom/CreateChannelView",
    component: Wrapper,
    args: { kind: "text", name: "game-night", busy: false, error: null },
} satisfies Meta<typeof Wrapper>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Text: Story = {};
export const Voice: Story = { args: { kind: "voice", name: "Game night" } };
export const NameMissing: Story = { args: { name: "", error: "nameRequired" } };
export const Creating: Story = { args: { busy: true } };
export const Failed: Story = { args: { error: "failed" } };
