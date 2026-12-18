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
 * With a screen share running, Signal's table and Ink's stage keep the share in view next to the participants.
 * Needs BabaCom's lk-jwt-service image (BABACOM_LK_JWT_IMAGE), because the share goes through its arbiter.
 */
test.use({
    matrixRTC: true,
    displayName: "Alice",
    permissions: ["microphone", "camera"],
    config: {
        default_theme: babacomConfig.default_theme,
        setting_defaults: { ...babacomConfig.setting_defaults, language: "en" },
    },
});

test.skip(({ homeserverType }) => homeserverType !== "synapse", "Needs Synapse's matrix_rtc configuration");
test.skip(!process.env.BABACOM_LK_JWT_IMAGE, "Needs BabaCom's lk-jwt-service image (BABACOM_LK_JWT_IMAGE)");

/** The browser's fake screen capture comes with system audio that BabaCom refuses, so share without sound. */
function shareWithoutSound(): void {
    const devices = navigator.mediaDevices;
    if (!devices?.getDisplayMedia) return;
    const getDisplayMedia = devices.getDisplayMedia.bind(devices);
    devices.getDisplayMedia = (options?: DisplayMediaStreamOptions) =>
        getDisplayMedia({ ...options, audio: false, systemAudio: "exclude" } as DisplayMediaStreamOptions);
}

function callFrame(page: Page): FrameLocator {
    return page.frameLocator('iframe[title="Element Call"]');
}

test.describe("BabaCom call layouts with a screen share", () => {
    test(
        "the table and the stage show the share beside the participants",
        { tag: ["@no-firefox", "@no-webkit"] },
        async ({ page, app, user }) => {
            test.setTimeout(240_000);
            await page.context().addInitScript(shareWithoutSound);
            await page.setViewportSize({ width: 1440, height: 900 });
            await rejectToast(page, "Verify this device");
            await rejectToast(page, "Notifications");
            await closeReleaseAnnouncementIfExists(page, "Introducing Sections");

            const roomId = await app.client.createRoom({
                name: "Voice room",
                power_level_content_override: { events: { "org.matrix.msc3401.call.member": 0 } },
            });
            await app.viewRoomById(roomId);
            await page.getByRole("button", { name: "Video call" }).click();
            await page.getByRole("menuitem", { name: "Element Call" }).click();
            await callFrame(page).getByTestId("lobby_joinCall").click();
            await expect(callFrame(page).getByTestId("videoTile").first()).toBeVisible({ timeout: 30_000 });

            await app.settings.setValue("theme", null, SettingLevel.ACCOUNT, "custom-Signal");
            await callFrame(page).getByRole("switch", { name: "Share screen" }).click();
            const share = callFrame(page).getByRole("region", { name: "Spotlight" });
            await expect(share).toBeVisible({ timeout: 30_000 });
            // The share sits above the table, which still lists the user
            const table = callFrame(page).getByRole("table", { name: "Participants" });
            await expect(table).toBeVisible();
            await expect(table.getByRole("row").nth(1)).toContainText(user.userId);
            await expect(table.getByRole("row").nth(1)).toContainText("Sharing screen");
            const shareBox = (await share.boundingBox())!;
            const tableBox = (await table.boundingBox())!;
            expect(shareBox.y + shareBox.height).toBeLessThanOrEqual(tableBox.y + 1);
            expect(shareBox.height).toBeGreaterThan(200);
            if (process.env.BABACOM_SHOTS_DIR) {
                await page.screenshot({ path: `${process.env.BABACOM_SHOTS_DIR}/signal-share.png` });
            }

            await app.settings.setValue("theme", null, SettingLevel.ACCOUNT, "custom-Ink");
            const figure = callFrame(page).getByRole("figure", { name: "Alice is sharing their screen" });
            await expect(figure).toBeVisible({ timeout: 30_000 });
            await expect(figure.getByRole("region", { name: "Spotlight" })).toBeVisible();
            const aside = callFrame(page).getByRole("complementary");
            await expect(aside.getByRole("timer", { name: "Time in call" })).toBeVisible();
            await expect(aside.getByRole("listitem")).toContainText(user.userId);
            const asideBox = (await aside.boundingBox())!;
            const figureBox = (await figure.boundingBox())!;
            expect(asideBox.x + asideBox.width).toBeLessThanOrEqual(figureBox.x + 1);
            expect(figureBox.width).toBeGreaterThan(400);
            if (process.env.BABACOM_SHOTS_DIR) {
                await page.screenshot({ path: `${process.env.BABACOM_SHOTS_DIR}/ink-share.png` });
            }
        },
    );
});
