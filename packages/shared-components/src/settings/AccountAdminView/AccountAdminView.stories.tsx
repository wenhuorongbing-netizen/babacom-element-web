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
    setNewInviteUses: fn(),
    setNewInviteExpiry: fn(),
    createInvite: fn(),
    copyInvite: fn(),
    revokeInvite: fn(),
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
        invites: [
            { code: "k3Hd9QwZ", usesAllowed: 1, completed: 0, usesLeft: 1, expiresText: "2026/12/24", expired: false },
            { code: "Rm2xP7vL", usesAllowed: 5, completed: 2, usesLeft: 3, expiresText: null, expired: false },
            { code: "a8TnB4cY", usesAllowed: 1, completed: 1, usesLeft: 0, expiresText: "2026/12/20", expired: false },
            { code: "Wq5eJ1sK", usesAllowed: 3, completed: 0, usesLeft: 3, expiresText: "2026/12/10", expired: true },
        ],
        newInviteUses: "1",
        newInviteUsesInvalid: false,
        newInviteExpiry: "7",
        creatingInvite: false,
        users: [
            { id: "@ez-gamer:matrix.beidi.games", displayName: "EZ", isAdmin: true, deactivated: false, isSelf: true },
            {
                id: "@mingyu:matrix.beidi.games",
                displayName: "明宇",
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

export const Loading: Story = { args: { loading: true, invites: [], users: [] } };

export const Empty: Story = { args: { invites: [], newInviteUses: "0", newInviteUsesInvalid: true } };

export const TunnelClosed: Story = { args: { error: { reason: "unreachable" }, invites: [], users: [] } };

export const TemporaryPassword: Story = {
    args: {
        temporaryPassword: {
            userId: "@mingyu:matrix.beidi.games",
            userName: "明宇",
            password: "Kp7xQm2RtW9vHn4Z",
        },
    },
};

export const ConfirmDeactivate: Story = {
    args: { confirmDeactivate: { userId: "@mingyu:matrix.beidi.games", userName: "明宇" } },
};
