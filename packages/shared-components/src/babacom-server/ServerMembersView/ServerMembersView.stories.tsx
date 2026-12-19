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

const mod = { id: "mod", name: "Mods", color: "#3498db" };
const fan = { id: "fan", name: "Fans", color: null };

const meta = {
    title: "BabaCom/ServerMembersView",
    component: Wrapper,
    args: {
        members: [
            {
                userId: "@alice:example.org",
                name: "Alice",
                owner: true,
                roles: [{ id: "admin", name: "Admins", color: "#e74c3c", removable: false }],
                assignable: [],
            },
            {
                userId: "@ming:example.org",
                name: "Ming",
                owner: false,
                roles: [{ ...mod, removable: true }],
                assignable: [fan],
            },
            { userId: "@lin:example.org", name: "Lin", owner: false, roles: [], assignable: [mod, fan] },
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
