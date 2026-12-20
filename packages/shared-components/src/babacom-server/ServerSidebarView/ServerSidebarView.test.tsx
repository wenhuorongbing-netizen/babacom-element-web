/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React from "react";
import { render, screen, within } from "@test-utils";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";

import {
    ServerSidebarView,
    type ServerSidebarChannel,
    type ServerSidebarViewModel,
    type ServerSidebarViewSnapshot,
} from "./ServerSidebarView";
import { MockViewModel } from "../../core/viewmodel";

const channel = (id: string, name: string, overrides: Partial<ServerSidebarChannel> = {}): ServerSidebarChannel => ({
    id,
    name,
    kind: "text",
    selected: false,
    unread: false,
    mentions: 0,
    participants: [],
    ...overrides,
});

const createSnapshot = (overrides: Partial<ServerSidebarViewSnapshot> = {}): ServerSidebarViewSnapshot => ({
    serverName: "Game night",
    canManageChannels: true,
    canInvite: true,
    user: { id: "@alice:example.org", name: "Alice" },
    categories: [
        { id: null, name: null, collapsed: false, channels: [channel("!rules", "rules")] },
        {
            id: "text",
            name: "Text channels",
            collapsed: false,
            channels: [
                channel("!general", "general", { selected: true }),
                channel("!lfg", "lfg", { unread: true }),
                channel("!clips", "clips", { unread: true, mentions: 3 }),
                channel("!old", "old"),
            ],
        },
        {
            id: "voice",
            name: "Voice channels",
            collapsed: false,
            channels: [
                channel("!voice", "Voice", {
                    kind: "voice",
                    participants: [{ id: "@bob:example.org", name: "Bob" }],
                }),
            ],
        },
    ],
    ...overrides,
});

type Actions = Omit<ServerSidebarViewModel, keyof MockViewModel<ServerSidebarViewSnapshot>>;

const createViewModel = (snapshot: ServerSidebarViewSnapshot): ServerSidebarViewModel =>
    Object.assign(new MockViewModel(snapshot), {
        openChannel: vi.fn(),
        toggleCategory: vi.fn(),
        createChannel: vi.fn(),
        createCategory: vi.fn(),
        invite: vi.fn(),
        openServerSettings: vi.fn(),
        leaveServer: vi.fn(),
        openUserSettings: vi.fn(),
    } satisfies Actions);

describe("ServerSidebarView", () => {
    it("lists channels by category and marks the open, unread and mentioned ones", () => {
        render(<ServerSidebarView vm={createViewModel(createSnapshot())} />);

        expect(screen.getByRole("button", { name: "rules" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "general" })).toHaveAttribute("aria-current", "page");
        expect(screen.getByRole("button", { name: "lfg, unread messages" })).toBeInTheDocument();
        expect(
            within(screen.getByRole("button", { name: "clips, unread mentions: 3" })).getByText("3"),
        ).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Text channels" })).toHaveAttribute("aria-expanded", "true");
    });

    it("shows a dot, not a number, on a channel that is unread without mentions", () => {
        render(<ServerSidebarView vm={createViewModel(createSnapshot())} />);

        const lfg = screen.getByRole("button", { name: "lfg, unread messages" });
        expect(lfg.querySelector('span[aria-hidden="true"]:empty')).not.toBeNull();
        expect(within(lfg).queryByText(/\d/)).toBeNull();
        expect(
            screen.getByRole("button", { name: "rules" }).querySelector('span[aria-hidden="true"]:empty'),
        ).toBeNull();
    });

    it("lists who is connected under a voice channel, with their Matrix ID", () => {
        render(<ServerSidebarView vm={createViewModel(createSnapshot())} />);

        const connected = screen.getByRole("list", { name: "Connected to Voice" });
        expect(within(connected).getByText("Bob")).toBeInTheDocument();
        expect(within(connected).getByRole("listitem")).toHaveAttribute("title", "@bob:example.org");
    });

    it("keeps only the open and unread channels of a collapsed category", () => {
        const snapshot = createSnapshot();
        snapshot.categories[1] = { ...snapshot.categories[1], collapsed: true };
        render(<ServerSidebarView vm={createViewModel(snapshot)} />);

        expect(screen.getByRole("button", { name: "Text channels" })).toHaveAttribute("aria-expanded", "false");
        expect(screen.getByRole("button", { name: "general" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "lfg, unread messages" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "old" })).not.toBeInTheDocument();
    });

    it("passes channel, category and add clicks to the view model", async () => {
        const vm = createViewModel(createSnapshot());
        render(<ServerSidebarView vm={vm} />);

        await userEvent.click(screen.getByRole("button", { name: "lfg, unread messages" }));
        expect(vm.openChannel).toHaveBeenCalledWith("!lfg");
        await userEvent.click(screen.getByRole("button", { name: "Voice channels" }));
        expect(vm.toggleCategory).toHaveBeenCalledWith("voice");
        await userEvent.click(screen.getByRole("button", { name: "Create channel in Voice channels" }));
        expect(vm.createChannel).toHaveBeenCalledWith("voice");
    });

    it("offers the server menu, with channel actions only for people who manage channels", async () => {
        const vm = createViewModel(createSnapshot());
        render(<ServerSidebarView vm={vm} />);

        await userEvent.click(screen.getByRole("button", { name: "Game night server menu" }));
        expect(screen.getByRole("menuitem", { name: "Create category" })).toBeInTheDocument();
        await userEvent.click(screen.getByRole("menuitem", { name: "Invite friends" }));
        expect(vm.invite).toHaveBeenCalled();
    });

    it("hides adding and inviting from members without those permissions", async () => {
        render(
            <ServerSidebarView vm={createViewModel(createSnapshot({ canManageChannels: false, canInvite: false }))} />,
        );

        expect(screen.queryByRole("button", { name: /Create channel in/ })).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Game night server menu" }));
        expect(screen.queryByRole("menuitem", { name: "Create channel" })).not.toBeInTheDocument();
        expect(screen.queryByRole("menuitem", { name: "Invite friends" })).not.toBeInTheDocument();
        expect(screen.getByRole("menuitem", { name: "Leave server" })).toBeInTheDocument();
    });

    it("shows the signed-in person with their Matrix ID and opens settings", async () => {
        const vm = createViewModel(createSnapshot());
        render(<ServerSidebarView vm={vm} />);

        expect(screen.getByText("@alice:example.org")).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "User settings" }));
        expect(vm.openUserSettings).toHaveBeenCalled();
    });
});
