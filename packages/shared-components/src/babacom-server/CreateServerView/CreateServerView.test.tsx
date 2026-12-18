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

import { CreateServerView, type CreateServerViewModel, type CreateServerViewSnapshot } from "./CreateServerView";
import { MockViewModel } from "../../core/viewmodel";

const createSnapshot = (overrides: Partial<CreateServerViewSnapshot> = {}): CreateServerViewSnapshot => ({
    name: "Alice's server",
    iconUrl: null,
    busy: false,
    error: null,
    ...overrides,
});

type Actions = Omit<CreateServerViewModel, keyof MockViewModel<CreateServerViewSnapshot>>;

const createViewModel = (snapshot: CreateServerViewSnapshot): CreateServerViewModel =>
    Object.assign(new MockViewModel(snapshot), {
        setName: vi.fn(),
        setIcon: vi.fn(),
        submit: vi.fn(),
        cancel: vi.fn(),
    } satisfies Actions);

describe("CreateServerView", () => {
    it("shows the name, an icon picker and what the server starts with", () => {
        render(<CreateServerView vm={createViewModel(createSnapshot())} />);
        expect(screen.getByRole("textbox", { name: "Server name" })).toHaveValue("Alice's server");
        expect(screen.getByRole("button", { name: "Add a server icon" })).toHaveTextContent("A");
        expect(screen.getByText(/starts with a text channel and a voice channel/)).toBeInTheDocument();
    });

    it("passes typing, the chosen icon, submit and cancel to the view model", async () => {
        const vm = createViewModel(createSnapshot({ name: "" }));
        const { container } = render(<CreateServerView vm={vm} />);
        await userEvent.type(screen.getByRole("textbox", { name: "Server name" }), "G");
        expect(vm.setName).toHaveBeenCalledWith("G");

        const icon = new File(["png"], "icon.png", { type: "image/png" });
        await userEvent.upload(container.querySelector<HTMLInputElement>('input[type="file"]')!, icon);
        expect(vm.setIcon).toHaveBeenCalledWith(icon);

        await userEvent.click(screen.getByRole("button", { name: "Create" }));
        expect(vm.submit).toHaveBeenCalled();
        await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
        expect(vm.cancel).toHaveBeenCalled();
    });

    it("previews the chosen icon and offers to remove it", async () => {
        const vm = createViewModel(createSnapshot({ iconUrl: "blob:icon" }));
        render(<CreateServerView vm={vm} />);
        expect(screen.getByRole("button", { name: "Change the server icon" }).querySelector("img")).toHaveAttribute(
            "src",
            "blob:icon",
        );
        await userEvent.click(screen.getByRole("button", { name: "Remove icon" }));
        expect(vm.setIcon).toHaveBeenCalledWith(null);
    });

    it("asks for a name", () => {
        render(<CreateServerView vm={createViewModel(createSnapshot({ name: "", error: "nameRequired" }))} />);
        expect(screen.getByText("Give the server a name.")).toBeInTheDocument();
    });

    it("disables the form while creating and explains a failure", () => {
        const { rerender } = render(<CreateServerView vm={createViewModel(createSnapshot({ busy: true }))} />);
        expect(screen.getByRole("button", { name: "Creating…" })).toBeDisabled();
        expect(screen.getByRole("textbox", { name: "Server name" })).toHaveAttribute("readonly");

        rerender(<CreateServerView vm={createViewModel(createSnapshot({ error: "failed" }))} />);
        expect(screen.getByText("Could not create the server")).toBeInTheDocument();
    });
});
