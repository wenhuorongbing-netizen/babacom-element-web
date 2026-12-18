/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import { type FrameLocator, type Page } from "@playwright/test";
import { closeReleaseAnnouncementIfExists, rejectToast } from "@element-hq/element-web-playwright-common";

import babacomConfig from "../../../config.babacom.json" with { type: "json" };
import { test, expect } from "../../element-web-test";
import { SettingLevel } from "../../../src/settings/SettingLevel";

/**
 * The call screen takes the active BabaCom theme's colours, follows theme changes during the call, and opens in
 * the theme's call layout. Needs BabaCom's patched Element Call (see `babacom-voice-controls.spec.ts`): the stock
 * widget knows only light and dark.
 */
test.use({
    matrixRTC: true,
    displayName: "Alice",
    permissions: ["microphone", "camera"],
    // Serve the themes exactly as BabaCom ships them, not a copy of them.
    config: {
        default_theme: babacomConfig.default_theme,
        setting_defaults: { ...babacomConfig.setting_defaults, language: "en" },
    },
});

test.skip(({ homeserverType }) => homeserverType !== "synapse", "Needs Synapse's matrix_rtc configuration");

const themes = babacomConfig.setting_defaults.custom_themes;

/** `#1C1712` as the browser reports it: `rgb(28, 23, 18)`. */
function rgb(hex: string): string {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return `rgb(${r}, ${g}, ${b})`;
}

function callFrame(page: Page): FrameLocator {
    return page.frameLocator('iframe[title="Element Call"]');
}

test.describe("BabaCom call theme", () => {
    test(
        "shows the active theme's colours in the call and follows theme changes",
        { tag: ["@no-firefox", "@no-webkit"] },
        async ({ page, app, user }) => {
            test.setTimeout(180_000);
            await rejectToast(page, "Verify this device");
            await rejectToast(page, "Notifications");
            await closeReleaseAnnouncementIfExists(page, "Introducing Sections");

            const callRoomId = await app.client.createRoom({
                name: "Call room",
                power_level_content_override: { events: { "org.matrix.msc3401.call.member": 0 } },
            });
            await app.viewRoomById(callRoomId);
            await page.getByRole("button", { name: "Video call" }).click();
            await page.getByRole("menuitem", { name: "Element Call" }).click();
            await expect(callFrame(page).getByTestId("lobby_joinCall")).toBeVisible({ timeout: 60_000 });
            await callFrame(page).getByTestId("lobby_joinCall").click();
            // Ember opens in spotlight, which shows the one participant twice: in the spotlight and in the strip.
            await expect(callFrame(page).getByTestId("videoTile").first()).toBeVisible({ timeout: 30_000 });

            const widgetBody = callFrame(page).locator("body");
            const ember = themes.find((theme) => theme.babacom.id === "ember")!;
            const ink = themes.find((theme) => theme.babacom.id === "ink")!;
            const canvas = "--cpd-color-bg-canvas-default";

            // Ember Den is the default theme
            await expect(widgetBody).toHaveAttribute("data-babacom-theme", "ember");
            await expect(widgetBody).toHaveClass(/cpd-theme-dark/);
            await expect(widgetBody).toHaveCSS("background-color", rgb(ember.compound[canvas]));
            // ...and opens in spotlight, which has neither the table nor the stage
            await expect(callFrame(page).locator("[data-layout]").first()).toHaveAttribute("data-layout", /^spotlight/);
            await expect(callFrame(page).getByRole("table", { name: "Participants" })).toHaveCount(0);
            await expect(callFrame(page).getByRole("timer", { name: "Time in call" })).toHaveCount(0);

            // Ink is light, which its name alone would not tell the widget
            await app.settings.setValue("theme", null, SettingLevel.ACCOUNT, `custom-${ink.name}`);
            await expect(widgetBody).toHaveAttribute("data-babacom-theme", "ink");
            await expect(widgetBody).toHaveClass(/cpd-theme-light/);
            await expect(widgetBody).toHaveCSS("background-color", rgb(ink.compound[canvas]));
            // Ink asks for the stage: a call timer and the participants as a list, each with their full Matrix ID
            const timer = callFrame(page).getByRole("timer", { name: "Time in call" });
            await expect(timer).toBeVisible();
            await expect(timer).toHaveText(/^\d+:\d{2}$/);
            const people = callFrame(page).getByRole("list", { name: "Participants" });
            await expect(people.getByRole("listitem")).toHaveCount(1);
            await expect(people.getByRole("listitem").first()).toContainText(user.userId);
            await expect(people.getByRole("listitem").first()).toContainText(/Mic on|Speaking|Muted/);

            // Signal asks for the table: one row per participant with name, Matrix ID and state in words
            await app.settings.setValue("theme", null, SettingLevel.ACCOUNT, "custom-Signal");
            await expect(widgetBody).toHaveAttribute("data-babacom-theme", "signal");
            const table = callFrame(page).getByRole("table", { name: "Participants" });
            await expect(table).toBeVisible();
            await expect(table.getByRole("columnheader")).toHaveText(["Level", "Participant", "Matrix ID", "Status"]);
            const row = table.getByRole("row").nth(1);
            await expect(row.getByRole("rowheader")).toContainText("Alice");
            await expect(row.getByRole("cell", { name: user.userId })).toBeVisible();
            await expect(callFrame(page).getByRole("timer", { name: "Time in call" })).toHaveCount(0);

            // A plain Element theme takes BabaCom's tokens away again
            await app.settings.setValue("theme", null, SettingLevel.ACCOUNT, "dark");
            await expect(widgetBody).not.toHaveAttribute("data-babacom-theme");
            await expect(widgetBody).toHaveClass(/cpd-theme-dark/);
            await expect(widgetBody).not.toHaveCSS("background-color", rgb(ember.compound[canvas]));
        },
    );
});
