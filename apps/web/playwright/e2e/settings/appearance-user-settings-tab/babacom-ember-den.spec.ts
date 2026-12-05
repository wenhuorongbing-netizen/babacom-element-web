/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import babacomConfig from "../../../../config.babacom.json" with { type: "json" };
import { expect, test } from ".";

/**
 * BabaCom ships its Ember Den theme as the default through `config.babacom.json`. A typo in a token name or a
 * missing `use_system_theme` default silently falls back to Element's colours, so check what the app renders.
 */
test.use({
    displayName: "Hanako",
    // Serve the theme exactly as BabaCom ships it, not a copy of it.
    config: {
        default_theme: babacomConfig.default_theme,
        setting_defaults: babacomConfig.setting_defaults,
    },
});

/** The value of a CSS custom property on the page's root element. */
function rootToken(name: string): string {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

test("uses the Ember Den theme by default", async ({ page, user, util }) => {
    await expect(page.locator("body")).toHaveClass(/cpd-theme-dark/);
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(28, 23, 18)");
    expect(await page.evaluate(rootToken, "--cpd-color-bg-canvas-default")).toBe("#1C1712");
    expect(await page.evaluate(rootToken, "--cpd-color-bg-action-primary-rest")).toBe("#E8833A");
    expect(await page.evaluate(rootToken, "--cpd-color-text-primary")).toBe("#F3EDE4");

    // The appearance settings show the theme as the user's choice, not the system's. Locate by role: the
    // production build CI tests strips `data-testid`, so the helpers built on the theme panel's test id find nothing.
    await util.openAppearanceTab();
    const settings = page.getByRole("dialog", { name: "Settings: Appearance" });
    await expect(settings.getByRole("switch", { name: "Match system theme" })).not.toBeChecked();
    await expect(settings.getByRole("radio", { name: "Ember Den" })).toBeChecked();
});
