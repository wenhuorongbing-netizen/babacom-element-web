/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import babacomConfig from "../../../../config.babacom.json" with { type: "json" };
import { expect, test } from ".";

/**
 * BabaCom ships four themes through `config.babacom.json`, with Ember Den as the default. A typo in a token name or a
 * missing `use_system_theme` default silently falls back to Element's colours, so check what the app renders.
 */
test.use({
    displayName: "Hanako",
    // Serve the themes exactly as BabaCom ships them, not a copy of them.
    config: {
        default_theme: babacomConfig.default_theme,
        custom_themes_only: babacomConfig.custom_themes_only,
        setting_defaults: { ...babacomConfig.setting_defaults, language: "en" },
    },
});

const themes = babacomConfig.setting_defaults.custom_themes;

/** The value of a CSS custom property on `<body>`, which carries the Compound theme class the tokens hang from. */
function bodyToken(name: string): string {
    return getComputedStyle(document.body).getPropertyValue(name).trim();
}

/** The first family in a theme's font stack, e.g. `Inter Tight`. */
function firstFamily(stack: string): string {
    return stack.split(",")[0].replaceAll('"', "").trim();
}

test("uses the Ember Den theme by default", async ({ page, user, util }) => {
    await expect(page.locator("body")).toHaveClass(/cpd-theme-dark/);
    await expect(page.locator("body")).toHaveAttribute("data-babacom-theme", "ember");
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(28, 23, 18)");
    expect(await page.evaluate(bodyToken, "--cpd-color-bg-canvas-default")).toBe("#1C1712");
    expect(await page.evaluate(bodyToken, "--cpd-color-bg-action-primary-rest")).toBe("#E8833A");
    expect(await page.evaluate(bodyToken, "--cpd-color-text-primary")).toBe("#F3EDE4");

    // The appearance settings show the theme as the user's choice, not the system's. Locate by role: the
    // production build CI tests strips `data-testid`, so the helpers built on the theme panel's test id find nothing.
    await util.openAppearanceTab();
    const settings = page.getByRole("dialog", { name: "Settings: Appearance" });
    await expect(settings.getByRole("switch", { name: "Match system theme" })).not.toBeChecked();
    await expect(settings.getByRole("radio", { name: "Ember Den" })).toBeChecked();
});

test("switches between BabaCom's themes", async ({ page, user, util }) => {
    await util.openAppearanceTab();
    const settings = page.getByRole("dialog", { name: "Settings: Appearance" });
    const body = page.locator("body");

    // Start from the end of the list so that every theme, Ember Den included, is a switch away from another one.
    for (const theme of [...themes].reverse()) {
        await test.step(theme.name, async () => {
            await settings.getByRole("radio", { name: theme.name }).click();
            await expect(settings.getByRole("radio", { name: theme.name })).toBeChecked();

            await expect(body).toHaveAttribute("data-babacom-theme", theme.babacom.id);
            await expect(body).toHaveClass(theme.is_dark ? /cpd-theme-dark/ : /cpd-theme-light/);
            for (const token of [
                "--cpd-color-bg-canvas-default",
                "--cpd-color-text-primary",
                "--cpd-color-bg-action-primary-rest",
            ]) {
                await expect
                    .poll(() => page.evaluate(bodyToken, token), { message: token })
                    .toBe((theme.compound as Partial<Record<string, string>>)[token]);
            }
            // Without its own font a custom theme falls back to the legacy Nunito stack.
            await expect(body).toHaveCSS("font-family", new RegExp(`^"?${firstFamily(theme.fonts.general)}"?,`));
        });
    }
});

test("previews each theme in its own colours while Ember Den is active", async ({ page, user, util }) => {
    await util.openAppearanceTab();
    const settings = page.getByRole("dialog", { name: "Settings: Appearance" });
    const ember = themes.find((theme) => theme.babacom.id === "ember")!;

    /** The canvas colour of the option that previews the named theme. */
    const previewCanvas = (name: string): Promise<string> =>
        settings
            .getByRole("radio", { name })
            .evaluate((radio) =>
                getComputedStyle(radio.closest("[data-theme-preview]")!)
                    .getPropertyValue("--cpd-color-bg-canvas-default")
                    .trim(),
            );

    const canvasOf = (theme: (typeof themes)[number]): string | undefined =>
        (theme.compound as Partial<Record<string, string>>)["--cpd-color-bg-canvas-default"];
    const shown = await Promise.all(themes.map(async (theme) => [theme.name, await previewCanvas(theme.name)]));
    expect(Object.fromEntries(shown)).toEqual(Object.fromEntries(themes.map((theme) => [theme.name, canvasOf(theme)])));
    // Each card keeps its own colours rather than taking on the active theme's.
    expect(await previewCanvas("Signal")).not.toBe(canvasOf(ember));
});

test("offers only BabaCom's themes, in config order", async ({ page, user, util }) => {
    await util.openAppearanceTab();
    const settings = page.getByRole("dialog", { name: "Settings: Appearance" });

    const cards = settings.locator("[data-theme-preview]");
    await expect(cards).toHaveCount(themes.length);
    expect(await cards.allTextContents()).toEqual(themes.map((theme) => theme.name));
});

test.describe("message layout follows the theme", () => {
    // Every BabaCom theme asks for Modern, so these tests move the layout by hand to see the theme put it back.
    test("every theme keeps the Modern layout while following", async ({ page, user, util }) => {
        await util.openAppearanceTab();
        const settings = page.getByRole("dialog", { name: "Settings: Appearance" });
        await expect(settings.getByRole("switch", { name: "Follow the theme" })).toBeChecked();

        for (const theme of themes) {
            await settings.getByRole("radio", { name: theme.name }).click();
            await expect(settings.getByRole("radio", { name: theme.name })).toBeChecked();
            await expect(settings.getByRole("radio", { name: "Modern" })).toBeChecked();
            await expect(settings.getByRole("switch", { name: "Follow the theme" })).toBeChecked();
        }
    });

    test("choosing a layout by hand stops the theme from setting it", async ({ page, user, util }) => {
        await util.openAppearanceTab();
        const settings = page.getByRole("dialog", { name: "Settings: Appearance" });
        await settings.getByRole("radio", { name: "IRC (experimental)" }).click();
        await expect(settings.getByRole("switch", { name: "Follow the theme" })).not.toBeChecked();

        // Another theme no longer touches the layout.
        await settings.getByRole("radio", { name: "Night" }).click();
        await expect(settings.getByRole("radio", { name: "Night" })).toBeChecked();
        await expect(settings.getByRole("radio", { name: "IRC (experimental)" })).toBeChecked();
    });

    test("turning following back on puts the theme's layout back", async ({ page, user, util }) => {
        await util.openAppearanceTab();
        const settings = page.getByRole("dialog", { name: "Settings: Appearance" });
        await settings.getByRole("radio", { name: "IRC (experimental)" }).click();
        await expect(settings.getByRole("switch", { name: "Follow the theme" })).not.toBeChecked();

        // Switching following back on applies the current theme's layout straight away.
        await settings.getByRole("switch", { name: "Follow the theme" }).click();
        await expect(settings.getByRole("radio", { name: "Modern" })).toBeChecked();
    });
});
