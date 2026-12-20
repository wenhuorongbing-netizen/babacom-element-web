/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React from "react";
import { render, screen } from "@test-utils";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";

import {
    type HomeConversation,
    HomeSidebarView,
    type HomeSidebarViewModel,
    type HomeSidebarViewSnapshot,
} from "./HomeSidebarView";
import { MockViewModel } from "../../core/viewmodel";

type Actions = Omit<HomeSidebarViewModel, keyof MockViewModel<HomeSidebarViewSnapshot>>;

const conversation = (overrides: Partial<HomeConversation>): HomeConversation => ({
    id: "!room",
    name: "Room",
    dm: null,
    memberCount: 3,
    invited: false,
    selected: false,
    unread: false,
    mentions: 0,
    ...overrides,
});

const createViewModel = (overrides: Partial<HomeSidebarViewSnapshot> = {}): HomeSidebarViewModel =>
    Object.assign(
        new MockViewModel<HomeSidebarViewSnapshot>({
            friendsSelected: true,
            incomingRequests: 0,
            conversations: [
                conversation({
                    id: "!ann",
                    name: "Ann",
                    dm: { userId: "@ann:example.org", presence: "online" },
                    unread: true,
                    mentions: 2,
                }),
                conversation({ id: "!crew", name: "Raid crew", memberCount: 4 }),
                conversation({ id: "!party", name: "Party", invited: true }),
            ],
            user: { id: "@me:example.org", name: "Me" },
            ...overrides,
        }),
        {
            openFriends: vi.fn(),
            openConversation: vi.fn(),
            startConversation: vi.fn(),
            search: vi.fn(),
            openUserSettings: vi.fn(),
        } satisfies Actions,
    );

describe("HomeSidebarView", () => {
    it("marks the friends page as the open page", () => {
        render(<HomeSidebarView vm={createViewModel()} />);
        expect(screen.getByRole("button", { name: "Friends" })).toHaveAttribute("aria-current", "page");
    });

    it("shows each direct message with the Matrix ID, presence and notifications, and groups with their size", () => {
        render(<HomeSidebarView vm={createViewModel()} />);
        const list = screen.getByRole("list", { name: "Direct messages" });
        expect(list).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Ann, @ann:example.org, Online, 2 notifications" }),
        ).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Raid crew, 4 members" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Party, Invitation" })).toBeInTheDocument();
    });

    it("shows a dot, not a number, on a conversation that is unread without mentions", () => {
        const vm = createViewModel({
            conversations: [conversation({ id: "!crew", name: "Raid crew", memberCount: 4, unread: true })],
        });
        render(<HomeSidebarView vm={vm} />);

        const row = screen.getByRole("button", { name: "Raid crew, 4 members, unread" });
        expect(row.querySelector('span[aria-hidden="true"]:empty')).not.toBeNull();
    });

    it("counts friend requests on the friends row", () => {
        render(<HomeSidebarView vm={createViewModel({ incomingRequests: 2, friendsSelected: false })} />);
        expect(screen.getByLabelText("2 friend requests")).toHaveTextContent("2");
        expect(screen.getByRole("button", { name: /^Friends/ })).not.toHaveAttribute("aria-current");
    });

    it("says so when there are no direct messages", () => {
        render(<HomeSidebarView vm={createViewModel({ conversations: [] })} />);
        expect(screen.getByText("No direct messages yet. Add a friend to start one.")).toBeInTheDocument();
    });

    it("calls the matching action for each button", async () => {
        const user = userEvent.setup();
        const vm = createViewModel();
        render(<HomeSidebarView vm={vm} />);

        await user.click(screen.getByRole("button", { name: "Find or start a conversation" }));
        await user.click(screen.getByRole("button", { name: "Friends" }));
        await user.click(screen.getByRole("button", { name: "Start a direct message" }));
        await user.click(screen.getByRole("button", { name: /^Raid crew/ }));
        await user.click(screen.getByRole("button", { name: "User settings" }));

        expect(vm.search).toHaveBeenCalled();
        expect(vm.openFriends).toHaveBeenCalled();
        expect(vm.startConversation).toHaveBeenCalled();
        expect(vm.openConversation).toHaveBeenCalledWith("!crew");
        expect(vm.openUserSettings).toHaveBeenCalled();
    });
});
