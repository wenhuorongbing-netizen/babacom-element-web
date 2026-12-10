/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React from "react";
import { Root } from "@vector-im/compound-web";
import { render as renderPlain } from "@test-utils";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";

import { ThemePreviewView, type ThemePreviewViewSnapshot } from "./ThemePreviewView";
import { MockViewModel } from "../../core/viewmodel";

const createSnapshot = (overrides: Partial<ThemePreviewViewSnapshot> = {}): ThemePreviewViewSnapshot => ({
    name: "Signal",
    layout: "irc",
    isDark: true,
    checked: false,
    disabled: false,
    ...overrides,
});

const createViewModel = (
    snapshot: ThemePreviewViewSnapshot,
): MockViewModel<ThemePreviewViewSnapshot> & { select: () => void } =>
    Object.assign(new MockViewModel(snapshot), { select: vi.fn() });

/** The cards sit inside the picker's form, which Compound's radio control needs. */
const render = (ui: React.ReactElement): ReturnType<typeof renderPlain> => renderPlain(<Root>{ui}</Root>);

describe("ThemePreviewView", () => {
    it("is a radio named after the theme", () => {
        const { getByRole } = render(<ThemePreviewView vm={createViewModel(createSnapshot())} />);
        expect(getByRole("radio", { name: "Signal" })).toBeInTheDocument();
    });

    it("shows whether the theme is chosen", () => {
        const { getByRole, rerender } = render(<ThemePreviewView vm={createViewModel(createSnapshot())} />);
        expect(getByRole("radio", { name: "Signal" })).not.toBeChecked();

        rerender(
            <Root>
                <ThemePreviewView vm={createViewModel(createSnapshot({ checked: true }))} />
            </Root>,
        );
        expect(getByRole("radio", { name: "Signal" })).toBeChecked();
    });

    it("selects the theme when the card is clicked", async () => {
        const vm = createViewModel(createSnapshot());
        const { getByRole } = render(<ThemePreviewView vm={vm} />);

        await userEvent.click(getByRole("radio", { name: "Signal" }));
        expect(vm.select).toHaveBeenCalledExactlyOnceWith();
    });

    it("cannot be selected while disabled", async () => {
        const vm = createViewModel(createSnapshot({ disabled: true }));
        const { getByRole } = render(<ThemePreviewView vm={vm} />);

        const radio = getByRole("radio", { name: "Signal" });
        expect(radio).toBeDisabled();
        await userEvent.click(radio);
        expect(vm.select).not.toHaveBeenCalled();
    });

    it("carries its own theme's tokens and is marked as a preview", () => {
        const vm = createViewModel(
            createSnapshot({ tokens: { "--cpd-color-bg-canvas-default": "#111417" }, isDark: true }),
        );
        const { getByRole } = render(<ThemePreviewView vm={vm} />);

        const card = getByRole("radio", { name: "Signal" }).closest<HTMLElement>("[data-theme-preview]")!;
        expect(card).not.toBeNull();
        expect(card.style.getPropertyValue("--cpd-color-bg-canvas-default")).toBe("#111417");
        expect(card).toHaveClass("cpd-theme-dark");
    });

    it("takes the light Compound theme for a light theme", () => {
        const { getByRole } = render(<ThemePreviewView vm={createViewModel(createSnapshot({ isDark: false }))} />);
        const card = getByRole("radio", { name: "Signal" }).closest("[data-theme-preview]");
        expect(card).toHaveClass("cpd-theme-light");
        expect(card).not.toHaveClass("cpd-theme-dark");
    });

    it.each(["group", "irc", "bubble"] as const)(
        "draws the %s message layout, hidden from assistive tech",
        (layout) => {
            const { container } = render(<ThemePreviewView vm={createViewModel(createSnapshot({ layout }))} />);
            const sample = container.querySelector(`[data-layout="${layout}"]`);
            expect(sample).toHaveAttribute("aria-hidden", "true");
        },
    );
});
