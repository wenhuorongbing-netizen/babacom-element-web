/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import babacomConfig from "../../../config.babacom.json" with { type: "json" };
import { test, expect } from "../../element-web-test";

/**
 * The sign-in and sign-up pages as BabaCom ships them: its brand, theme and Chinese wording, with nothing left over
 * from Element (photo, logo, footer links) and no mention of Matrix or of which server you sign in to.
 */
test.use({
    config: {
        brand: babacomConfig.brand,
        branding: babacomConfig.branding,
        embedded_pages: babacomConfig.embedded_pages,
        disable_3pid_login: babacomConfig.disable_3pid_login,
        disable_login_language_selector: babacomConfig.disable_login_language_selector,
        default_theme: babacomConfig.default_theme,
        custom_themes_only: babacomConfig.custom_themes_only,
        custom_translations_url: babacomConfig.custom_translations_url,
        setting_defaults: { ...babacomConfig.setting_defaults, language: "zh-hans" },
    },
});

test.describe("BabaCom sign-in page", () => {
    test("opens straight to sign-in with the BabaCom brand and the theme's own page colour", async ({ page }) => {
        // login_for_welcome: a signed-out visitor skips Element's welcome screen.
        await page.goto("/#/welcome");
        await expect(page).toHaveURL(/#\/login$/);

        const brand = page.getByRole("complementary");
        await expect(brand.getByText("BabaCom", { exact: true })).toBeVisible();
        await expect(brand.getByText("和朋友开黑、聊天、共享屏幕。")).toBeVisible();
        // The mark is decorative (empty alt) because the brand name is written next to it, so it has no img role.
        await expect(brand.locator("img")).toHaveAttribute("src", "vector-icons/babacom-mark.svg");

        // No background photo, and the page follows the BabaCom theme.
        const background = await page.locator(".mx_AuthPage").evaluate((el) => (el as HTMLElement).style.background);
        expect(background).toBe("");
        await expect(page.locator("body")).toHaveAttribute("data-babacom-theme", "ember");
    });

    test("asks only for a username and password", async ({ page }) => {
        await page.goto("/#/login");
        await expect(page.getByRole("textbox", { name: "用户名" })).toBeVisible();
        await expect(page.getByLabel("密码", { exact: true })).toBeVisible();

        // disable_3pid_login removes the username / email / phone picker.
        await expect(page.getByRole("combobox")).toHaveCount(0);
        // Neither the footer links nor the server name are shown.
        await expect(page.getByRole("contentinfo")).toHaveCount(0);
        await expect(page.getByText(/matrix/i)).toHaveCount(0);
    });

    test("uses the same layout for sign-up", async ({ page }) => {
        await page.goto("/#/register");
        await expect(page.getByRole("complementary").getByText("BabaCom", { exact: true })).toBeVisible();
        await expect(page.getByRole("contentinfo")).toHaveCount(0);
        await expect(page.getByText(/matrix/i)).toHaveCount(0);
    });
});
