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

import { type FriendsPerson, FriendsView, type FriendsViewModel, type FriendsViewSnapshot } from "./FriendsView";
import { MockViewModel } from "../../core/viewmodel";

type Actions = Omit<FriendsViewModel, keyof MockViewModel<FriendsViewSnapshot>>;

const person = (overrides: Partial<FriendsPerson>): FriendsPerson => ({
    userId: "@ann:example.org",
    name: "Ann",
    presence: "online",
    request: null,
    busy: false,
    ...overrides,
});

const createViewModel = (overrides: Partial<FriendsViewSnapshot> = {}): FriendsViewModel =>
    Object.assign(
        new MockViewModel<FriendsViewSnapshot>({
            tab: "online",
            people: [person({})],
            incomingRequests: 0,
            addFriend: { userId: "", state: "idle", sentTo: null, example: "@name:example.org" },
            ...overrides,
        }),
        {
            setTab: vi.fn(),
            message: vi.fn(),
            accept: vi.fn(),
            decline: vi.fn(),
            cancelRequest: vi.fn(),
            unblock: vi.fn(),
            setAddFriendId: vi.fn(),
            sendFriendRequest: vi.fn(),
        } satisfies Actions,
    );

describe("FriendsView", () => {
    it("shows the friends heading and the open tab", () => {
        render(<FriendsView vm={createViewModel()} />);
        expect(screen.getByRole("heading", { level: 1, name: "Friends" })).toBeInTheDocument();
        expect(screen.getByRole("tab", { name: "Online" })).toHaveAttribute("aria-selected", "true");
        expect(screen.getByRole("tabpanel")).toHaveAccessibleName("Online");
    });

    it("lists people with their Matrix ID and presence in words, and opens the direct message", async () => {
        const user = userEvent.setup();
        const vm = createViewModel();
        render(<FriendsView vm={vm} />);

        expect(screen.getByText("Online — 1")).toBeInTheDocument();
        expect(screen.getByText("@ann:example.org")).toBeInTheDocument();
        expect(screen.getByText("Online", { selector: "span" })).toBeInTheDocument();
        await user.click(screen.getByRole("button", { name: "Message Ann" }));
        expect(vm.message).toHaveBeenCalledWith("@ann:example.org");
    });

    it("offers to accept or decline incoming requests and to cancel outgoing ones", async () => {
        const user = userEvent.setup();
        const vm = createViewModel({
            tab: "pending",
            incomingRequests: 1,
            people: [
                person({ request: "incoming" }),
                person({ userId: "@bob:example.org", name: "Bob", request: "outgoing" }),
            ],
        });
        render(<FriendsView vm={vm} />);

        expect(screen.getByText("Incoming friend request")).toBeInTheDocument();
        expect(screen.getByText("Outgoing friend request")).toBeInTheDocument();
        await user.click(screen.getByRole("button", { name: "Accept Ann" }));
        await user.click(screen.getByRole("button", { name: "Decline Ann" }));
        await user.click(screen.getByRole("button", { name: "Cancel request to Bob" }));
        expect(vm.accept).toHaveBeenCalledWith("@ann:example.org");
        expect(vm.decline).toHaveBeenCalledWith("@ann:example.org");
        expect(vm.cancelRequest).toHaveBeenCalledWith("@bob:example.org");
        expect(screen.queryByRole("button", { name: "Message Ann" })).not.toBeInTheDocument();
    });

    it("disables a person's buttons while an answer is on its way", () => {
        render(
            <FriendsView
                vm={createViewModel({ tab: "pending", people: [person({ request: "incoming", busy: true })] })}
            />,
        );
        expect(screen.getByRole("button", { name: "Accept Ann" })).toBeDisabled();
    });

    it("unblocks blocked people", async () => {
        const user = userEvent.setup();
        const vm = createViewModel({ tab: "blocked", people: [person({ presence: "offline" })] });
        render(<FriendsView vm={vm} />);
        await user.click(screen.getByRole("button", { name: "Unblock" }));
        expect(vm.unblock).toHaveBeenCalledWith("@ann:example.org");
    });

    it("explains an empty tab", () => {
        render(<FriendsView vm={createViewModel({ tab: "all", people: [] })} />);
        expect(screen.getByText("No friends yet. Add one with their Matrix ID.")).toBeInTheDocument();
    });

    it("switches tabs", async () => {
        const user = userEvent.setup();
        const vm = createViewModel({ incomingRequests: 3 });
        render(<FriendsView vm={vm} />);
        expect(screen.getByRole("tab", { name: "Pending, 3 friend requests" })).toBeInTheDocument();
        await user.click(screen.getByRole("tab", { name: "Add friend" }));
        expect(vm.setTab).toHaveBeenCalledWith("add");
    });

    it("sends a friend request from the add friend tab", async () => {
        const user = userEvent.setup();
        const vm = createViewModel({ tab: "add" });
        render(<FriendsView vm={vm} />);

        expect(screen.getByRole("button", { name: "Send friend request" })).toBeDisabled();
        await user.type(screen.getByRole("textbox", { name: "Matrix ID" }), "@");
        expect(vm.setAddFriendId).toHaveBeenCalledWith("@");
    });

    it("submits a typed Matrix ID and shows the result", async () => {
        const user = userEvent.setup();
        const vm = createViewModel({
            tab: "add",
            addFriend: { userId: "@bob:example.org", state: "notFound", sentTo: null, example: "@name:example.org" },
        });
        const { rerender } = render(<FriendsView vm={vm} />);

        expect(screen.getByText("No one has that Matrix ID. Check the spelling.")).toBeInTheDocument();
        await user.click(screen.getByRole("button", { name: "Send friend request" }));
        expect(vm.sendFriendRequest).toHaveBeenCalled();

        rerender(
            <FriendsView
                vm={createViewModel({
                    tab: "add",
                    addFriend: { userId: "", state: "sent", sentTo: "@bob:example.org", example: "@name:example.org" },
                })}
            />,
        );
        expect(screen.getByText("Friend request sent to @bob:example.org.")).toBeInTheDocument();
    });
});
