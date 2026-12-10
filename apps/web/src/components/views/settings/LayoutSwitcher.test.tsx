/*
 * Copyright 2024 New Vector Ltd.
 * Copyright 2024 The Matrix.org Foundation C.I.C.
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR GPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

// @vitest-environment happy-dom

import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act, render, screen, waitFor } from "test-utils-rtl";
import { stubClient } from "test-utils";

import { LayoutSwitcher } from "./LayoutSwitcher";
import MatrixClientContext from "../../../contexts/MatrixClientContext";
import SettingsStore from "../../../settings/SettingsStore";
import { SettingLevel } from "../../../settings/SettingLevel";
import { Layout } from "../../../settings/enums/Layout";
import SdkConfig from "../../../SdkConfig";

describe("<LayoutSwitcher />", () => {
    const matrixClient = stubClient();
    const profileInfo = {
        displayname: "Alice",
    };

    async function renderLayoutSwitcher() {
        const renderResult = render(
            <MatrixClientContext.Provider value={matrixClient}>
                <LayoutSwitcher />
            </MatrixClientContext.Provider>,
        );

        // Wait for the profile info to be displayed in the event tile preview
        // Also avoid act warning
        await waitFor(() => expect(screen.getAllByText(profileInfo.displayname).length).toBe(3));
        return renderResult;
    }

    beforeEach(async () => {
        await SettingsStore.setValue("layout", null, SettingLevel.DEVICE, Layout.Group);
        vi.mocked(matrixClient).getProfileInfo.mockResolvedValue(profileInfo);
    });

    it("should render", async () => {
        const { asFragment } = await renderLayoutSwitcher();
        expect(asFragment()).toMatchSnapshot();
    });

    describe("layout selection", () => {
        it("should display the modern layout", async () => {
            await renderLayoutSwitcher();
            expect(screen.getByRole("radio", { name: "Modern" })).toBeChecked();
        });

        it("should change the layout when selected", async () => {
            await renderLayoutSwitcher();
            act(() => screen.getByRole("radio", { name: "Message bubbles" }).click());

            // The radio follows the setting, so it is checked once the setting has been written.
            await waitFor(() => expect(screen.getByRole("radio", { name: "Message bubbles" })).toBeChecked());
            expect(SettingsStore.getValue("layout")).toBe(Layout.Bubble);
        });
    });

    describe("compact layout", () => {
        beforeEach(async () => {
            await SettingsStore.setValue("useCompactLayout", null, SettingLevel.DEVICE, false);
        });

        it("should be enabled", async () => {
            await SettingsStore.setValue("useCompactLayout", null, SettingLevel.DEVICE, true);
            await renderLayoutSwitcher();

            expect(screen.getByRole("switch", { name: "Show compact text and messages" })).toBeChecked();
        });

        it("should change the setting when toggled", async () => {
            await renderLayoutSwitcher();
            act(() => screen.getByRole("switch", { name: "Show compact text and messages" }).click());

            await waitFor(() => expect(SettingsStore.getValue("useCompactLayout")).toBe(true));
        });

        it("should be disabled when the modern layout is not enabled", async () => {
            await SettingsStore.setValue("layout", null, SettingLevel.DEVICE, Layout.Bubble);
            await renderLayoutSwitcher();
            expect(screen.getByRole("switch", { name: "Show compact text and messages" })).toBeDisabled();
        });

        it("should keep layout previews at the default density", async () => {
            await SettingsStore.setValue("useCompactLayout", null, SettingLevel.DEVICE, true);
            const { container } = await renderLayoutSwitcher();

            const groupPreviewSender = container.querySelector(
                '[data-testid="event-tile-slot-sender"] [data-event-layout="group"]',
            );
            expect(groupPreviewSender).toHaveAttribute("data-event-density", "default");
        });
    });

    describe("following the theme", () => {
        const followSwitch = (): HTMLElement => screen.getByRole("switch", { name: "Follow the theme" });

        beforeEach(async () => {
            await SettingsStore.setValue("theme", null, SettingLevel.DEVICE, "custom-Signal");
            await SettingsStore.setValue("babacom.layoutFollowsTheme", null, SettingLevel.DEVICE, true);
            // A BabaCom theme with a layout, the way config.babacom.json defines it.
            SdkConfig.put({
                setting_defaults: {
                    custom_themes: [{ name: "Signal", babacom: { id: "signal", layout: "irc", compact: true } }],
                },
            });
        });

        // Put back every setting these tests write, so later tests start from the defaults.
        afterEach(async () => {
            await SettingsStore.setValue("theme", null, SettingLevel.DEVICE, "light");
            await SettingsStore.setValue("babacom.layoutFollowsTheme", null, SettingLevel.DEVICE, null);
            await SettingsStore.setValue("useCompactLayout", null, SettingLevel.DEVICE, null);
            SdkConfig.reset();
        });

        it("is hidden for a theme without a layout", async () => {
            await SettingsStore.setValue("theme", null, SettingLevel.DEVICE, "light");
            await renderLayoutSwitcher();
            expect(screen.queryByRole("switch", { name: "Follow the theme" })).not.toBeInTheDocument();
        });

        it("is on by default", async () => {
            await renderLayoutSwitcher();
            expect(followSwitch()).toBeChecked();
        });

        it("turns off when a layout is picked by hand, and keeps that layout", async () => {
            await renderLayoutSwitcher();
            act(() => screen.getByRole("radio", { name: "Message bubbles" }).click());

            await waitFor(() => expect(SettingsStore.getValue("babacom.layoutFollowsTheme")).toBe(false));
            await waitFor(() => expect(followSwitch()).not.toBeChecked());
            expect(SettingsStore.getValue("layout")).toBe(Layout.Bubble);
        });

        it("turns off when the compact switch is flipped", async () => {
            await renderLayoutSwitcher();
            act(() => screen.getByRole("switch", { name: "Show compact text and messages" }).click());

            await waitFor(() => expect(SettingsStore.getValue("babacom.layoutFollowsTheme")).toBe(false));
        });

        it("applies the theme's layout when turned back on", async () => {
            await SettingsStore.setValue("babacom.layoutFollowsTheme", null, SettingLevel.DEVICE, false);
            await renderLayoutSwitcher();
            act(() => followSwitch().click());

            await waitFor(() => expect(SettingsStore.getValue("layout")).toBe(Layout.IRC));
            expect(SettingsStore.getValue("babacom.layoutFollowsTheme")).toBe(true);
        });
    });
});
