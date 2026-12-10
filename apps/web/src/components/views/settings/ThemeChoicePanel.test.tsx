/*
Copyright 2024 New Vector Ltd.
Copyright 2021 The Matrix.org Foundation C.I.C.

SPDX-License-Identifier: AGPL-3.0-only OR GPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

// @vitest-environment happy-dom

import { describe, it, expect, beforeEach, afterEach, vi, type Mocked } from "vitest";
import { render, screen, waitFor } from "test-utils-rtl";
import React, { act } from "react";

import { ThemeChoicePanel } from "./ThemeChoicePanel";
import SettingsStore from "../../../settings/SettingsStore";
import ThemeWatcher from "../../../settings/watchers/ThemeWatcher";
import { SettingLevel } from "../../../settings/SettingLevel";
import SdkConfig from "../../../SdkConfig";

vi.mock("../../../settings/watchers/ThemeWatcher");

describe("<ThemeChoicePanel />", () => {
    /**
     * Enable or disable the system theme
     * @param enable
     */
    async function enableSystemTheme(enable: boolean) {
        await SettingsStore.setValue("use_system_theme", null, SettingLevel.DEVICE, enable);
    }

    /**
     * Set the theme
     * @param theme
     */
    async function setTheme(theme: string) {
        await SettingsStore.setValue("theme", null, SettingLevel.DEVICE, theme);
    }

    beforeEach(async () => {
        vi.mocked(ThemeWatcher).mockImplementation(function () {
            return {
                isSystemThemeSupported: vi.fn().mockReturnValue(true),
            } as unknown as Mocked<ThemeWatcher>;
        });

        await enableSystemTheme(false);
        await setTheme("light");
    });

    it("offers the built-in themes and the high contrast theme", () => {
        render(<ThemeChoicePanel />);
        const names = screen.getAllByRole("radio").map((radio) => radio.closest("[data-theme-preview]")?.textContent);
        expect(names).toEqual(["Light", "Dark", "High contrast"]);
    });

    describe("theme selection", () => {
        describe("system theme", () => {
            it("should disable Match system theme", async () => {
                render(<ThemeChoicePanel />);
                expect(screen.getByRole("switch", { name: "Match system theme" })).not.toBeChecked();
            });

            it("should enable Match system theme", async () => {
                await enableSystemTheme(true);

                render(<ThemeChoicePanel />);
                expect(screen.getByRole("switch", { name: "Match system theme" })).toBeChecked();
            });

            it("should change the system theme when clicked", async () => {
                vi.spyOn(SettingsStore, "setValue");

                render(<ThemeChoicePanel />);
                act(() => screen.getByRole("switch", { name: "Match system theme" }).click());

                // The system theme should be enabled
                expect(screen.getByRole("switch", { name: "Match system theme" })).toBeChecked();
                expect(SettingsStore.setValue).toHaveBeenCalledWith("use_system_theme", null, "device", true);
            });
        });

        describe("theme selection", () => {
            it("should disable theme selection when system theme is enabled", async () => {
                await enableSystemTheme(true);
                render(<ThemeChoicePanel />);

                // We expect all the themes to be disabled
                const themes = screen.getAllByRole("radio");
                themes.forEach((theme) => {
                    expect(theme).toBeDisabled();
                });
            });

            it("should enable theme selection when system theme is disabled", async () => {
                render(<ThemeChoicePanel />);

                // We expect all the themes to be disabled
                const themes = screen.getAllByRole("radio");
                themes.forEach((theme) => {
                    expect(theme).not.toBeDisabled();
                });
            });

            it("should have light theme selected", async () => {
                render(<ThemeChoicePanel />);

                // We expect the light theme to be selected
                const lightTheme = screen.getByRole("radio", { name: "Light" });
                expect(lightTheme).toBeChecked();

                // And the dark theme shouldn't be selected
                const darkTheme = screen.getByRole("radio", { name: "Dark" });
                expect(darkTheme).not.toBeChecked();
            });

            it("should switch to dark theme", async () => {
                vi.spyOn(SettingsStore, "setValue");

                render(<ThemeChoicePanel />);

                const darkTheme = screen.getByRole("radio", { name: "Dark" });
                const lightTheme = screen.getByRole("radio", { name: "Light" });
                expect(darkTheme).not.toBeChecked();

                // Switch to the dark theme
                act(() => darkTheme.click());
                expect(SettingsStore.setValue).toHaveBeenCalledWith("theme", null, "device", "dark");

                // Dark theme is now selected
                await waitFor(() => expect(darkTheme).toBeChecked());
                // Light theme is not selected anymore
                expect(lightTheme).not.toBeChecked();
                // The setting should be updated
                expect(SettingsStore.setValue).toHaveBeenCalledWith("theme", null, "device", "dark");
            });
        });
    });

    describe("custom theme", () => {
        const aliceTheme = { name: "Alice theme", is_dark: true, colors: {} };

        beforeEach(async () => {
            await SettingsStore.setValue("custom_themes", null, SettingLevel.DEVICE, [aliceTheme]);
        });

        afterEach(() => {
            SettingsStore.reset();
        });

        it("should display custom theme after the built-in ones", () => {
            render(<ThemeChoicePanel />);

            expect(screen.getByRole("radio", { name: aliceTheme.name })).toBeInTheDocument();
            const names = screen
                .getAllByRole("radio")
                .map((radio) => radio.closest("[data-theme-preview]")?.textContent);
            expect(names).toEqual(["Light", "Dark", "High contrast", aliceTheme.name]);
        });
    });

    describe("with custom_themes_only", () => {
        const themes = ["Zeta", "Alpha", "Mid"].map((name) => ({ name, is_dark: false, colors: {} }));

        beforeEach(async () => {
            SdkConfig.put({ custom_themes_only: true, setting_defaults: { custom_themes: themes } });
            await SettingsStore.setValue("custom_themes", null, SettingLevel.DEVICE, themes);
        });

        afterEach(() => {
            SdkConfig.reset();
            SettingsStore.reset();
        });

        it("offers only the custom themes, in config order", () => {
            render(<ThemeChoicePanel />);
            const names = screen
                .getAllByRole("radio")
                .map((radio) => radio.closest("[data-theme-preview]")?.textContent);
            expect(names).toEqual(["Zeta", "Alpha", "Mid"]);
        });

        it("selects a theme by its id", async () => {
            vi.spyOn(SettingsStore, "setValue");
            render(<ThemeChoicePanel />);

            act(() => screen.getByRole("radio", { name: "Alpha" }).click());

            expect(SettingsStore.setValue).toHaveBeenCalledWith("theme", null, "device", "custom-Alpha");
        });
    });

    describe("theme previews", () => {
        const inkTheme = {
            name: "Ink",
            is_dark: false,
            compound: { "--cpd-color-bg-canvas-default": "#f4efe6", "not-a-token": "red" },
        };

        beforeEach(async () => {
            await SettingsStore.setValue("custom_themes", null, SettingLevel.DEVICE, [inkTheme]);
        });

        afterEach(() => {
            SettingsStore.reset();
        });

        function previewOf(themeName: string): HTMLElement {
            return screen.getByRole("radio", { name: themeName }).closest<HTMLElement>("[data-theme-preview]")!;
        }

        it("shows each custom theme in its own colours, whichever theme is active", () => {
            render(<ThemeChoicePanel />);

            const ink = previewOf(inkTheme.name);
            expect(ink.style.getPropertyValue("--cpd-color-bg-canvas-default")).toBe("#f4efe6");
            expect(ink.style.getPropertyValue("not-a-token")).toBe("");
        });

        it("marks built-in themes as previews without overriding their colours", () => {
            render(<ThemeChoicePanel />);

            expect(previewOf("Light").style.getPropertyValue("--cpd-color-bg-canvas-default")).toBe("");
        });
    });
});
