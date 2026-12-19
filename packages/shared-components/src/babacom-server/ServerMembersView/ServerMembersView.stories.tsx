/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React from "react";
import { type Meta, type StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

import { ServerMembersView, type ServerMembersViewSnapshot } from "./ServerMembersView";
import { useMockedViewModel } from "../../core/viewmodel";

const actions = { setQuery: fn(), addRole: fn(), removeRole: fn() };

const Wrapper = (state: ServerMembersViewSnapshot) => (
    <div style={{ maxWidth: 760 }}>
        <ServerMembersView vm={useMockedViewModel(state, actions)} />
    </div>
);

const mod = { id: "mod", name: "版主", color: "#3498db" };
const fan = { id: "fan", name: "老粉", color: null };

const meta = {
    title: "BabaCom/ServerMembersView",
    component: Wrapper,
    args: {
        members: [
            {
                userId: "@jack:beidi.games",
                name: "EZ-gamer",
                owner: true,
                roles: [{ id: "admin", name: "管理员", color: "#e74c3c", removable: false }],
                assignable: [],
            },
            {
                userId: "@xiaoming:beidi.games",
                name: "小明",
                owner: false,
                roles: [{ ...mod, removable: true }],
                assignable: [fan],
            },
            { userId: "@lin:beidi.games", name: "阿林", owner: false, roles: [], assignable: [mod, fan] },
        ],
        query: "",
        busy: false,
        error: null,
    },
} satisfies Meta<typeof Wrapper>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const NoMatches: Story = { args: { query: "zz", members: [] } };
export const Failed: Story = { args: { error: "failed" } };
