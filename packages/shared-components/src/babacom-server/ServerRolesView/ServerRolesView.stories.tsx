/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React from "react";
import { type Meta, type StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

import { type ServerPermissionId, ServerRolesView, type ServerRolesViewSnapshot } from "./ServerRolesView";
import { useMockedViewModel } from "../../core/viewmodel";

const actions = {
    select: fn(),
    createRole: fn(),
    setName: fn(),
    saveName: fn(),
    setColor: fn(),
    setHoist: fn(),
    setPermission: fn(),
    moveUp: fn(),
    moveDown: fn(),
    deleteRole: fn(),
    cancelDelete: fn(),
};

const own: ServerPermissionId[] = ["manage_channels", "kick"];
const inherited: ServerPermissionId[] = ["invite", "send_messages", "connect_voice"];
const ALL: ServerPermissionId[] = [
    "administrator",
    "manage_server",
    "manage_channels",
    "manage_roles",
    "kick",
    "ban",
    "invite",
    "manage_messages",
    "mention_everyone",
    "send_messages",
    "connect_voice",
    "take_over_share",
];

const Wrapper = (state: ServerRolesViewSnapshot) => (
    <div style={{ maxWidth: 760 }}>
        <ServerRolesView vm={useMockedViewModel(state, actions)} />
    </div>
);

const meta = {
    title: "BabaCom/ServerRolesView",
    component: Wrapper,
    args: {
        roles: [
            { id: "admin", name: "Admins", color: "#e74c3c", memberCount: 1 },
            { id: "mod", name: "Mods", color: "#3498db", memberCount: 3 },
            { id: "fan", name: "Fans", color: null, memberCount: 12 },
            { id: "everyone", name: "@everyone", color: null, memberCount: 20 },
        ],
        selectedId: "mod",
        editor: {
            id: "mod",
            name: "Mods",
            color: "#3498db",
            hoist: true,
            editable: true,
            permissions: ALL.map((id) => ({
                id,
                state: own.includes(id) ? "own" : inherited.includes(id) ? "inherited" : "off",
                editable: !inherited.includes(id),
            })),
            canMoveUp: false,
            canMoveDown: true,
            canDelete: true,
            confirmingDelete: false,
        },
        canCreate: true,
        busy: false,
        error: null,
    },
} satisfies Meta<typeof Wrapper>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Everyone: Story = {
    args: {
        selectedId: "everyone",
        editor: {
            ...meta.args.editor,
            id: "everyone",
            name: "@everyone",
            color: null,
            permissions: ALL.map((id) => ({ id, state: inherited.includes(id) ? "own" : "off", editable: true })),
        },
    },
};
export const AboveOwnRole: Story = {
    args: {
        selectedId: "admin",
        canCreate: false,
        editor: {
            ...meta.args.editor,
            id: "admin",
            name: "Admins",
            color: "#e74c3c",
            editable: false,
            permissions: ALL.map((id) => ({
                id,
                state: id === "administrator" ? "own" : "inherited",
                editable: false,
            })),
            canMoveUp: false,
            canMoveDown: false,
            canDelete: false,
        },
    },
};
// A short permission list keeps the delete confirmation inside the screenshot.
export const ConfirmingDelete: Story = {
    args: {
        editor: {
            ...meta.args.editor,
            permissions: meta.args.editor.permissions.slice(0, 2),
            confirmingDelete: true,
        },
    },
};
export const Failed: Story = { args: { error: "notAllowed" } };
