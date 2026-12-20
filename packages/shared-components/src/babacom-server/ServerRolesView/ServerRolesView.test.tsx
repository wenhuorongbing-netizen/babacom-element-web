/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React from "react";
import strings from "../../i18n/strings/en_EN.json";
import { render, screen } from "@test-utils";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";

import { ServerRolesView, type ServerRolesViewModel, type ServerRolesViewSnapshot } from "./ServerRolesView";
import { MockViewModel } from "../../core/viewmodel";

/** English text of this view's strings. */
const k = (key: keyof typeof strings.babacom_server.roles): string => strings.babacom_server.roles[key];

const createSnapshot = (overrides: Partial<ServerRolesViewSnapshot> = {}): ServerRolesViewSnapshot => ({
    roles: [
        { id: "mod", name: "Mods", color: "#3498db", memberCount: 2 },
        { id: "everyone", name: "@everyone", color: null, memberCount: 5 },
    ],
    selectedId: "mod",
    editor: {
        id: "mod",
        name: "Mods",
        color: "#3498db",
        hoist: false,
        editable: true,
        permissions: [
            { id: "kick", state: "own", editable: true },
            { id: "ban", state: "off", editable: true },
            { id: "send_messages", state: "inherited", editable: false },
        ],
        canMoveUp: false,
        canMoveDown: true,
        canDelete: true,
        confirmingDelete: false,
    },
    canCreate: true,
    busy: false,
    error: null,
    ...overrides,
});

type Actions = Omit<ServerRolesViewModel, keyof MockViewModel<ServerRolesViewSnapshot>>;

const createViewModel = (snapshot: ServerRolesViewSnapshot): ServerRolesViewModel =>
    Object.assign(new MockViewModel(snapshot), {
        select: vi.fn(),
        createRole: vi.fn(),
        setName: vi.fn(),
        saveName: vi.fn(),
        setColor: vi.fn(),
        setHoist: vi.fn(),
        setPermission: vi.fn(),
        moveUp: vi.fn(),
        moveDown: vi.fn(),
        deleteRole: vi.fn(),
        cancelDelete: vi.fn(),
    } satisfies Actions);

describe("ServerRolesView", () => {
    it("lists the roles and selects one", async () => {
        const vm = createViewModel(createSnapshot());
        render(<ServerRolesView vm={vm} />);
        expect(screen.getByRole("button", { name: /Mods/ })).toHaveAttribute("aria-current", "true");
        await userEvent.click(screen.getByRole("button", { name: new RegExp(k("everyone")) }));
        expect(vm.select).toHaveBeenCalledWith("everyone");
        await userEvent.click(screen.getByRole("button", { name: k("create") }));
        expect(vm.createRole).toHaveBeenCalled();
    });

    it("edits the name, colour and member list setting", async () => {
        const vm = createViewModel(createSnapshot());
        render(<ServerRolesView vm={vm} />);
        const name = screen.getByRole("textbox", { name: k("name_label") });
        await userEvent.type(name, "!");
        expect(vm.setName).toHaveBeenCalledWith("Mods!");
        await userEvent.tab();
        expect(vm.saveName).toHaveBeenCalled();
        expect(screen.getByRole("button", { name: "#3498db" })).toHaveAttribute("aria-pressed", "true");
        await userEvent.click(screen.getByRole("button", { name: "#e74c3c" }));
        expect(vm.setColor).toHaveBeenCalledWith("#e74c3c");
        await userEvent.click(screen.getByRole("button", { name: k("color_default") }));
        expect(vm.setColor).toHaveBeenCalledWith(null);
        await userEvent.click(screen.getByRole("switch", { name: k("hoist_label") }));
        expect(vm.setHoist).toHaveBeenCalledWith(true);
    });

    it("shows own, inherited and missing permissions and flips them", async () => {
        const vm = createViewModel(createSnapshot());
        render(<ServerRolesView vm={vm} />);
        expect(screen.getByRole("switch", { name: k("permission_kick") })).toBeChecked();
        const sendMessages = screen.getByRole("switch", { name: k("permission_send_messages") });
        expect(sendMessages).toBeChecked();
        expect(sendMessages).toHaveAttribute("aria-disabled", "true");
        expect(screen.getByText(k("inherited"))).toBeInTheDocument();
        await userEvent.click(sendMessages);
        expect(vm.setPermission).not.toHaveBeenCalled();
        await userEvent.click(screen.getByRole("switch", { name: k("permission_ban") }));
        expect(vm.setPermission).toHaveBeenCalledWith("ban", true);
        await userEvent.click(screen.getByRole("switch", { name: k("permission_kick") }));
        expect(vm.setPermission).toHaveBeenCalledWith("kick", false);
    });

    it("moves and deletes the role, asking first", async () => {
        const vm = createViewModel(createSnapshot());
        const { rerender } = render(<ServerRolesView vm={vm} />);
        expect(screen.getByRole("button", { name: k("move_up") })).toBeDisabled();
        await userEvent.click(screen.getByRole("button", { name: k("move_down") }));
        expect(vm.moveDown).toHaveBeenCalled();
        await userEvent.click(screen.getByRole("button", { name: k("delete") }));
        expect(vm.deleteRole).toHaveBeenCalled();

        const confirming = createViewModel(
            createSnapshot({ editor: { ...createSnapshot().editor, confirmingDelete: true } }),
        );
        rerender(<ServerRolesView vm={confirming} />);
        expect(screen.getByRole("button", { name: k("delete_confirm") })).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
        expect(confirming.cancelDelete).toHaveBeenCalled();
    });

    it("locks a role above the person's own and explains why", () => {
        const snapshot = createSnapshot();
        render(
            <ServerRolesView
                vm={createViewModel({
                    ...snapshot,
                    editor: { ...snapshot.editor, editable: false, canDelete: false, canMoveDown: false },
                })}
            />,
        );
        expect(screen.getByText(k("locked"))).toBeInTheDocument();
        expect(screen.getByRole("textbox", { name: k("name_label") })).toHaveAttribute("readonly");
        expect(screen.getByRole("switch", { name: k("hoist_label") })).toHaveAttribute("aria-disabled", "true");
        expect(screen.getByRole("button", { name: k("delete") })).toBeDisabled();
    });

    it("shows @everyone without name, colour or position controls", () => {
        const snapshot = createSnapshot();
        render(
            <ServerRolesView
                vm={createViewModel({
                    ...snapshot,
                    selectedId: "everyone",
                    editor: { ...snapshot.editor, id: "everyone" },
                })}
            />,
        );
        expect(screen.getByRole("heading", { name: k("everyone_title") })).toBeInTheDocument();
        expect(screen.queryByRole("textbox", { name: k("name_label") })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: k("delete") })).not.toBeInTheDocument();
    });

    it("explains a failed change", () => {
        render(<ServerRolesView vm={createViewModel(createSnapshot({ error: "notAllowed" }))} />);
        expect(screen.getByText(k("error_not_allowed"))).toBeInTheDocument();
    });
});
