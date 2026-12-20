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

import { ServerMembersView, type ServerMembersViewModel, type ServerMembersViewSnapshot } from "./ServerMembersView";
import { MockViewModel } from "../../core/viewmodel";

/** English text of this view's strings. */
const k = (key: keyof typeof strings.babacom_server.members): string => strings.babacom_server.members[key];

const createSnapshot = (overrides: Partial<ServerMembersViewSnapshot> = {}): ServerMembersViewSnapshot => ({
    members: [
        {
            userId: "@owner:example.org",
            name: "Ana",
            owner: true,
            roles: [{ id: "admin", name: "Admins", color: "#e74c3c", removable: false }],
            assignable: [],
        },
        {
            userId: "@bob:example.org",
            name: "Bob",
            owner: false,
            roles: [{ id: "mod", name: "Mods", color: "#3498db", removable: true }],
            assignable: [{ id: "fan", name: "Fans", color: null }],
        },
    ],
    query: "",
    busy: false,
    error: null,
    ...overrides,
});

type Actions = Omit<ServerMembersViewModel, keyof MockViewModel<ServerMembersViewSnapshot>>;

const createViewModel = (snapshot: ServerMembersViewSnapshot): ServerMembersViewModel =>
    Object.assign(new MockViewModel(snapshot), {
        setQuery: vi.fn(),
        addRole: vi.fn(),
        removeRole: vi.fn(),
    } satisfies Actions);

describe("ServerMembersView", () => {
    it("shows each member with their Matrix ID and roles", () => {
        render(<ServerMembersView vm={createViewModel(createSnapshot())} />);
        expect(screen.getByText("@bob:example.org")).toBeInTheDocument();
        expect(screen.getByText(k("owner"))).toBeInTheDocument();
        const bobRoles = screen.getByRole("list", { name: "Roles of Bob" });
        expect(bobRoles).toHaveTextContent("Mods");
        expect(screen.queryByRole("button", { name: /from Ana/ })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Give Ana a role" })).not.toBeInTheDocument();
    });

    it("gives and takes roles", async () => {
        const vm = createViewModel(createSnapshot());
        render(<ServerMembersView vm={vm} />);
        await userEvent.click(screen.getByRole("button", { name: "Remove Mods from Bob" }));
        expect(vm.removeRole).toHaveBeenCalledWith("@bob:example.org", "mod");
        await userEvent.click(screen.getByRole("button", { name: "Give Bob a role" }));
        await userEvent.click(screen.getByRole("menuitem", { name: "Fans" }));
        expect(vm.addRole).toHaveBeenCalledWith("@bob:example.org", "fan");
    });

    it("searches", async () => {
        const vm = createViewModel(createSnapshot());
        render(<ServerMembersView vm={vm} />);
        await userEvent.type(screen.getByRole("searchbox", { name: k("search_label") }), "b");
        expect(vm.setQuery).toHaveBeenCalledWith("b");
    });

    it("says when nobody matches and explains a failure", () => {
        const { rerender } = render(<ServerMembersView vm={createViewModel(createSnapshot({ members: [] }))} />);
        expect(screen.getByText(k("empty"))).toBeInTheDocument();
        rerender(<ServerMembersView vm={createViewModel(createSnapshot({ error: "failed" }))} />);
        expect(screen.getByText(k("error_failed"))).toBeInTheDocument();
    });
});
