/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React from "react";
import { type Meta, type StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

import { CreateCategoryView, type CreateCategoryViewSnapshot } from "./CreateCategoryView";
import { useMockedViewModel } from "../../core/viewmodel";

const actions = { setName: fn(), submit: fn(), cancel: fn() };

const Wrapper = (state: CreateCategoryViewSnapshot) => (
    <div style={{ maxWidth: 480 }}>
        <CreateCategoryView vm={useMockedViewModel(state, actions)} />
    </div>
);

const meta = {
    title: "BabaCom/CreateCategoryView",
    component: Wrapper,
    args: { name: "Game rooms", busy: false, error: null },
} satisfies Meta<typeof Wrapper>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const NameMissing: Story = { args: { name: "", error: "nameRequired" } };
export const Creating: Story = { args: { busy: true } };
export const Failed: Story = { args: { error: "failed" } };
