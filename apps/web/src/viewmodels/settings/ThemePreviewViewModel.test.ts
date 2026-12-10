/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from "vitest";

import { ThemePreviewViewModel } from "./ThemePreviewViewModel";
import SettingsStore from "../../settings/SettingsStore";
import { SettingLevel } from "../../settings/SettingLevel";
import dispatcher from "../../dispatcher/dispatcher";
import { Action } from "../../dispatcher/actions";

const props = {
    id: "custom-Signal",
    name: "Signal",
    layout: "irc" as const,
    isDark: true,
    tokens: { "--cpd-color-bg-canvas-default": "#111417" },
    checked: false,
    disabled: false,
};

describe("ThemePreviewViewModel", () => {
    afterEach(() => vi.restoreAllMocks());

    it("describes the theme card from its props", () => {
        const vm = new ThemePreviewViewModel(props);
        expect(vm.getSnapshot()).toEqual({
            name: "Signal",
            layout: "irc",
            isDark: true,
            tokens: { "--cpd-color-bg-canvas-default": "#111417" },
            checked: false,
            disabled: false,
        });
    });

    it("follows the panel's choice and the system-theme lock", () => {
        const vm = new ThemePreviewViewModel(props);
        const listener = vi.fn();
        vm.subscribe(listener);

        vm.update({ checked: true, disabled: true });
        expect(vm.getSnapshot()).toMatchObject({ checked: true, disabled: true });
        expect(listener).toHaveBeenCalledTimes(1);

        vm.update({ checked: true, disabled: true });
        expect(listener).toHaveBeenCalledTimes(1);
    });

    describe("select", () => {
        it("sets the theme on this device and rechecks it straight away", () => {
            const setValue = vi.spyOn(SettingsStore, "setValue").mockResolvedValue();
            const dispatch = vi.spyOn(dispatcher, "dispatch").mockImplementation(() => {});

            new ThemePreviewViewModel(props).select();

            expect(setValue).toHaveBeenCalledExactlyOnceWith("theme", null, SettingLevel.DEVICE, "custom-Signal");
            // The settings watcher only fires once the echo returns, so the change is forced locally.
            expect(dispatch).toHaveBeenCalledExactlyOnceWith({
                action: Action.RecheckTheme,
                forceTheme: "custom-Signal",
            });
        });

        it("does nothing for the theme that is already chosen", () => {
            const setValue = vi.spyOn(SettingsStore, "setValue").mockResolvedValue();
            const dispatch = vi.spyOn(dispatcher, "dispatch").mockImplementation(() => {});

            new ThemePreviewViewModel({ ...props, checked: true }).select();

            expect(setValue).not.toHaveBeenCalled();
            expect(dispatch).not.toHaveBeenCalled();
        });

        it("rechecks the stored theme when it cannot be saved", async () => {
            vi.spyOn(SettingsStore, "setValue").mockRejectedValue(new Error("no"));
            const dispatch = vi.spyOn(dispatcher, "dispatch").mockImplementation(() => {});

            new ThemePreviewViewModel(props).select();
            await vi.waitFor(() => expect(dispatch).toHaveBeenCalledTimes(2));

            expect(dispatch).toHaveBeenLastCalledWith({ action: Action.RecheckTheme });
        });
    });
});
