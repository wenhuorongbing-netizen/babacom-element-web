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

import {
    CreateCategoryView,
    type CreateCategoryViewModel,
    type CreateCategoryViewSnapshot,
} from "./CreateCategoryView";
import { MockViewModel } from "../../core/viewmodel";

// The strings are merged into the translation files separately, so a missing one renders as its key
/** English text of this view's strings. */
const k = (key: keyof typeof strings.babacom_server.create_category): string =>
    strings.babacom_server.create_category[key];

const createSnapshot = (overrides: Partial<CreateCategoryViewSnapshot> = {}): CreateCategoryViewSnapshot => ({
    name: "Games",
    busy: false,
    error: null,
    ...overrides,
});

type Actions = Omit<CreateCategoryViewModel, keyof MockViewModel<CreateCategoryViewSnapshot>>;

const createViewModel = (snapshot: CreateCategoryViewSnapshot): CreateCategoryViewModel =>
    Object.assign(new MockViewModel(snapshot), {
        setName: vi.fn(),
        submit: vi.fn(),
        cancel: vi.fn(),
    } satisfies Actions);

describe("CreateCategoryView", () => {
    it("shows the name", () => {
        render(<CreateCategoryView vm={createViewModel(createSnapshot())} />);
        expect(screen.getByRole("textbox", { name: k("name_label") })).toHaveValue("Games");
    });

    it("passes typing, submit and cancel to the view model", async () => {
        const vm = createViewModel(createSnapshot({ name: "" }));
        render(<CreateCategoryView vm={vm} />);
        await userEvent.type(screen.getByRole("textbox", { name: k("name_label") }), "G");
        expect(vm.setName).toHaveBeenCalledWith("G");
        await userEvent.click(screen.getByRole("button", { name: k("submit") }));
        expect(vm.submit).toHaveBeenCalled();
        await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
        expect(vm.cancel).toHaveBeenCalled();
    });

    it("asks for a name", () => {
        render(<CreateCategoryView vm={createViewModel(createSnapshot({ name: "", error: "nameRequired" }))} />);
        expect(screen.getByText(k("name_required"))).toBeInTheDocument();
    });

    it("disables the form while creating and explains a failure", () => {
        const { rerender } = render(<CreateCategoryView vm={createViewModel(createSnapshot({ busy: true }))} />);
        expect(screen.getByRole("button", { name: k("creating") })).toBeDisabled();
        expect(screen.getByRole("textbox", { name: k("name_label") })).toHaveAttribute("readonly");

        rerender(<CreateCategoryView vm={createViewModel(createSnapshot({ error: "failed" }))} />);
        expect(screen.getByText(k("failed_title"))).toBeInTheDocument();
    });
});
