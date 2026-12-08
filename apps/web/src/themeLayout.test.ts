/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from "vitest";

import { logger } from "matrix-js-sdk/src/logger";

import SettingsStore from "./settings/SettingsStore";
import { SettingLevel } from "./settings/SettingLevel";
import { Layout } from "./settings/enums/Layout";
import { applyThemeLayout, onThemeChange, setCompactByHand, setFollowingTheme, setLayoutByHand } from "./themeLayout";
import { getBabacomLayout } from "./theme";

vi.mock("./theme", () => ({ getBabacomLayout: vi.fn() }));

const layouts: Record<string, ReturnType<typeof getBabacomLayout>> = {
    "custom-Signal": { layout: "irc", compact: true },
    "custom-Ink": { layout: "group", compact: false },
    "custom-Dense": { layout: "group", compact: true },
};

const set = (name: "layout" | "useCompactLayout" | "babacom.layoutFollowsTheme", value: unknown): Promise<void> =>
    SettingsStore.setValue(name, null, SettingLevel.DEVICE, value as never);

describe("themeLayout", () => {
    beforeEach(async () => {
        vi.mocked(getBabacomLayout).mockImplementation((id) => layouts[id]);
        await set("babacom.layoutFollowsTheme", true);
        await set("layout", Layout.Group);
        await set("useCompactLayout", false);
    });

    it("follows the theme by default", () => {
        expect(SettingsStore.getDefaultValue("babacom.layoutFollowsTheme")).toBe(true);
    });

    describe("applyThemeLayout", () => {
        it("writes the theme's layout while following", async () => {
            await applyThemeLayout("custom-Signal");
            expect(SettingsStore.getValue("layout")).toBe(Layout.IRC);
        });

        it("writes the compact flag for a layout that shows it", async () => {
            await applyThemeLayout("custom-Dense");
            expect(SettingsStore.getValue("layout")).toBe(Layout.Group);
            expect(SettingsStore.getValue("useCompactLayout")).toBe(true);
        });

        it("stores the compact flag even where the layout hides it, so Modern shows it later", async () => {
            await applyThemeLayout("custom-Signal");
            expect(SettingsStore.getValue("useCompactLayout")).toBe(false);
            await set("layout", Layout.Group);
            expect(SettingsStore.getValue("useCompactLayout")).toBe(true);
        });

        it("leaves the layout alone once following is off", async () => {
            await set("babacom.layoutFollowsTheme", false);
            await applyThemeLayout("custom-Signal");
            expect(SettingsStore.getValue("layout")).toBe(Layout.Group);
        });

        it("leaves the layout alone for a theme that names none", async () => {
            await set("layout", Layout.Bubble);
            await applyThemeLayout("light");
            expect(SettingsStore.getValue("layout")).toBe(Layout.Bubble);
        });
    });

    describe("setFollowingTheme", () => {
        it("applies the current theme's layout when turned on", async () => {
            await set("babacom.layoutFollowsTheme", false);
            await setFollowingTheme(true, "custom-Signal");
            expect(SettingsStore.getValue("babacom.layoutFollowsTheme")).toBe(true);
            expect(SettingsStore.getValue("layout")).toBe(Layout.IRC);
        });

        it("keeps the layout when turned off", async () => {
            await applyThemeLayout("custom-Signal");
            await setFollowingTheme(false, "custom-Signal");
            expect(SettingsStore.getValue("babacom.layoutFollowsTheme")).toBe(false);
            expect(SettingsStore.getValue("layout")).toBe(Layout.IRC);
        });
    });

    describe("picking by hand", () => {
        it("turns following off and sets the layout", async () => {
            await setLayoutByHand(Layout.Bubble);
            expect(SettingsStore.getValue("babacom.layoutFollowsTheme")).toBe(false);
            expect(SettingsStore.getValue("layout")).toBe(Layout.Bubble);
        });

        it("keeps a hand-picked layout across a theme change", async () => {
            await setLayoutByHand(Layout.Group);
            await applyThemeLayout("custom-Signal");
            expect(SettingsStore.getValue("layout")).toBe(Layout.Group);
        });

        it("turns following off when the compact switch is flipped", async () => {
            await setCompactByHand(true);
            expect(SettingsStore.getValue("babacom.layoutFollowsTheme")).toBe(false);
            expect(SettingsStore.getValue("useCompactLayout")).toBe(true);
        });
    });

    describe("onThemeChange", () => {
        it("applies the new theme's layout", async () => {
            onThemeChange("custom-Signal");
            await vi.waitFor(() => expect(SettingsStore.getValue("layout")).toBe(Layout.IRC));
        });

        it("logs rather than throws when the layout cannot be written", async () => {
            const warn = vi.spyOn(logger, "warn").mockImplementation(() => {});
            vi.spyOn(SettingsStore, "setValue").mockRejectedValueOnce(new Error("read-only"));

            expect(() => onThemeChange("custom-Signal")).not.toThrow();
            await vi.waitFor(() =>
                expect(warn).toHaveBeenCalledWith("Could not apply the theme's layout", expect.any(Error)),
            );
            vi.restoreAllMocks();
        });
    });
});
