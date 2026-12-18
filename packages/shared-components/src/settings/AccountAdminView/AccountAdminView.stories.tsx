/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React from "react";
import { type Meta, type StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

import { AccountAdminView, type AccountAdminViewSnapshot } from "./AccountAdminView";
import { useMockedViewModel } from "../../core/viewmodel";

const actions = {
    refresh: fn(),
    resetPassword: fn(),
    copyTemporaryPassword: fn(),
    dismissTemporaryPassword: fn(),
    askDeactivate: fn(),
    cancelDeactivate: fn(),
    confirmDeactivate: fn(),
};

const Wrapper = (state: AccountAdminViewSnapshot) => (
    <div style={{ maxWidth: 640 }}>
        <AccountAdminView vm={useMockedViewModel(state, actions)} />
    </div>
);

const meta = {
    title: "Settings/AccountAdminView",
    component: Wrapper,
    args: {
        loading: false,
        error: null,
        users: [
            { id: "@ez-gamer:matrix.beidi.games", displayName: "EZ", isAdmin: true, deactivated: false, isSelf: true },
            {
                id: "@mingyu:matrix.beidi.games",
                displayName: "Mingyu",
                isAdmin: false,
                deactivated: false,
                isSelf: false,
            },
            { id: "@hana:matrix.beidi.games", displayName: null, isAdmin: false, deactivated: false, isSelf: false },
            {
                id: "@old-friend:matrix.beidi.games",
                displayName: "Leo",
                isAdmin: false,
                deactivated: true,
                isSelf: false,
            },
        ],
        busyId: null,
        temporaryPassword: null,
        confirmDeactivate: null,
        notice: null,
    },
} satisfies Meta<typeof Wrapper>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Loading: Story = { args: { loading: true, users: [] } };

export const TunnelClosed: Story = { args: { error: { reason: "unreachable" }, users: [] } };

export const TemporaryPassword: Story = {
    args: {
        temporaryPassword: {
            userId: "@mingyu:matrix.beidi.games",
            userName: "Mingyu",
            password: "Kp7xQm2RtW9vHn4Z",
        },
    },
};

export const ConfirmDeactivate: Story = {
    args: { confirmDeactivate: { userId: "@mingyu:matrix.beidi.games", userName: "Mingyu" } },
};
