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

import { CreateChannelView, type CreateChannelViewModel, type CreateChannelViewSnapshot } from "./CreateChannelView";
import { MockViewModel } from "../../core/viewmodel";

// The strings are merged into the translation files separately, so a missing one renders as its key
/** English text of this view's strings. */
const k = (key: keyof typeof strings.babacom_server.create_channel): string =>
    strings.babacom_server.create_channel[key];

const createSnapshot = (overrides: Partial<CreateChannelViewSnapshot> = {}): CreateChannelViewSnapshot => ({
    kind: "text",
    name: "general",
    busy: false,
    error: null,
    ...overrides,
});

type Actions = Omit<CreateChannelViewModel, keyof MockViewModel<CreateChannelViewSnapshot>>;

const createViewModel = (snapshot: CreateChannelViewSnapshot): CreateChannelViewModel =>
    Object.assign(new MockViewModel(snapshot), {
        setKind: vi.fn(),
        setName: vi.fn(),
        submit: vi.fn(),
        cancel: vi.fn(),
    } satisfies Actions);

describe("CreateChannelView", () => {
    it("offers a text and a voice type and shows the name with a hash for text", () => {
        render(<CreateChannelView vm={createViewModel(createSnapshot())} />);
        expect(screen.getByRole("radio", { name: `${k("text")} ${k("text_hint")}` })).toBeChecked();
        expect(screen.getByRole("radio", { name: `${k("voice")} ${k("voice_hint")}` })).not.toBeChecked();
        expect(screen.getByRole("textbox", { name: k("name_label") })).toHaveValue("general");
        expect(screen.getByText("#", { selector: "[aria-hidden]" })).toBeInTheDocument();
    });

    it("drops the hash for voice channels", () => {
        render(<CreateChannelView vm={createViewModel(createSnapshot({ kind: "voice" }))} />);
        expect(screen.getByRole("radio", { name: `${k("voice")} ${k("voice_hint")}` })).toBeChecked();
        expect(screen.queryByText("#", { selector: "span[aria-hidden]" })).not.toBeInTheDocument();
    });

    it("passes the type, typing, submit and cancel to the view model", async () => {
        const vm = createViewModel(createSnapshot({ name: "" }));
        render(<CreateChannelView vm={vm} />);
        await userEvent.click(screen.getByRole("radio", { name: `${k("voice")} ${k("voice_hint")}` }));
        expect(vm.setKind).toHaveBeenCalledWith("voice");
        await userEvent.type(screen.getByRole("textbox", { name: k("name_label") }), "g");
        expect(vm.setName).toHaveBeenCalledWith("g");
        await userEvent.click(screen.getByRole("button", { name: k("submit") }));
        expect(vm.submit).toHaveBeenCalled();
        await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
        expect(vm.cancel).toHaveBeenCalled();
    });

    it("asks for a name", () => {
        render(<CreateChannelView vm={createViewModel(createSnapshot({ name: "", error: "nameRequired" }))} />);
        expect(screen.getByText(k("name_required"))).toBeInTheDocument();
    });

    it("disables the form while creating and explains a failure", () => {
        const { rerender } = render(<CreateChannelView vm={createViewModel(createSnapshot({ busy: true }))} />);
        expect(screen.getByRole("button", { name: k("creating") })).toBeDisabled();
        expect(screen.getByRole("textbox", { name: k("name_label") })).toHaveAttribute("readonly");

        rerender(<CreateChannelView vm={createViewModel(createSnapshot({ error: "failed" }))} />);
        expect(screen.getByText(k("failed_title"))).toBeInTheDocument();
    });
});
