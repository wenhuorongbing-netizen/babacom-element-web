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

import { ChannelHeaderView, type ChannelHeaderViewModel, type ChannelHeaderViewSnapshot } from "./ChannelHeaderView";
import { MockViewModel } from "../../core/viewmodel";

type Actions = Omit<ChannelHeaderViewModel, keyof MockViewModel<ChannelHeaderViewSnapshot>>;

const createViewModel = (overrides: Partial<ChannelHeaderViewSnapshot> = {}): ChannelHeaderViewModel =>
    Object.assign(
        new MockViewModel<ChannelHeaderViewSnapshot>({
            name: "general",
            kind: "text",
            topic: "Say hi",
            openPanel: "members",
            ...overrides,
        }),
        {
            openChannelInfo: vi.fn(),
            toggleThreads: vi.fn(),
            togglePins: vi.fn(),
            toggleMemberList: vi.fn(),
            search: vi.fn(),
        } satisfies Actions,
    );

describe("ChannelHeaderView", () => {
    it("shows the channel name as the page heading, with its topic", () => {
        render(<ChannelHeaderView vm={createViewModel()} />);
        expect(screen.getByRole("heading", { level: 1, name: "general" })).toBeInTheDocument();
        expect(screen.getByText("Say hi")).toBeInTheDocument();
        expect(screen.getByText("#")).toBeInTheDocument();
    });

    it("leaves out the topic when there is none", () => {
        render(<ChannelHeaderView vm={createViewModel({ topic: null, kind: "voice" })} />);
        expect(screen.queryByText("Say hi")).not.toBeInTheDocument();
        expect(screen.queryByText("#")).not.toBeInTheDocument();
    });

    it("marks the button of the open panel as pressed", () => {
        render(<ChannelHeaderView vm={createViewModel({ openPanel: "pins" })} />);
        expect(screen.getByRole("button", { name: "Pinned messages" })).toHaveAttribute("aria-pressed", "true");
        expect(screen.getByRole("button", { name: "Member list" })).toHaveAttribute("aria-pressed", "false");
        expect(screen.getByRole("button", { name: "Threads" })).toHaveAttribute("aria-pressed", "false");
    });

    it("calls the matching action for each button", async () => {
        const user = userEvent.setup();
        const vm = createViewModel();
        render(<ChannelHeaderView vm={vm} />);

        await user.click(screen.getByRole("button", { name: "Details of general" }));
        await user.click(screen.getByRole("button", { name: "Threads" }));
        await user.click(screen.getByRole("button", { name: "Pinned messages" }));
        await user.click(screen.getByRole("button", { name: "Member list" }));
        await user.click(screen.getByRole("button", { name: "Search general" }));

        expect(vm.openChannelInfo).toHaveBeenCalled();
        expect(vm.toggleThreads).toHaveBeenCalled();
        expect(vm.togglePins).toHaveBeenCalled();
        expect(vm.toggleMemberList).toHaveBeenCalled();
        expect(vm.search).toHaveBeenCalled();
    });
});
