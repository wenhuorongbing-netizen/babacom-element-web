/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import { readdirSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import config from "../config.babacom.json";

interface BabaComTheme {
    name: string;
    babacom?: { id: string; layout?: string; compact?: boolean; callLayout?: string };
    colors?: Record<string, string>;
    // Partial: a theme overrides only some tokens, so the JSON's inferred type has optional keys.
    compound?: Partial<Record<string, string>>;
}

const themes = config.setting_defaults.custom_themes as BabaComTheme[];

/** WCAG relative luminance of a `#RRGGBB` colour. */
function luminance(hex: string): number {
    const [r, g, b] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
}

// Every surface a BabaCom theme sets, and the colours drawn on them.
const SURFACES = ["bg-canvas-default", "bg-subtle-secondary", "bg-subtle-primary"];
const TEXT = ["text-primary", "text-secondary", "text-placeholder", "text-critical-primary", "text-action-accent"];
const BOUNDARIES = ["border-interactive-secondary", "border-focused"];
const SOLIDS = ["bg-action-primary-rest", "bg-action-primary-hovered", "bg-action-primary-pressed"];

describe("BabaCom themes in config.babacom.json", () => {
    it("ships the four themes with their ids, Ember Den first as the default", () => {
        expect(themes.map((t) => [t.name, t.babacom?.id])).toEqual([
            ["Ember Den", "ember"],
            ["Ink", "ink"],
            ["Signal", "signal"],
            ["Night", "night"],
        ]);
        expect(config.default_theme).toBe("custom-Ember Den");
    });

    it("gives each theme the message layout its spec asks for", () => {
        expect(themes.map((t) => [t.babacom?.id, t.babacom?.layout, t.babacom?.compact])).toEqual([
            ["ember", "group", false],
            ["ink", "group", false],
            ["signal", "group", false],
            ["night", "group", false],
        ]);
    });

    it("offers only these themes in the picker", () => {
        expect((config as { custom_themes_only?: boolean }).custom_themes_only).toBe(true);
    });

    describe.each(themes.map((t) => [t.name, t] as const))("%s", (_name, theme) => {
        const token = (name: string): string => {
            const value = theme.compound?.[`--cpd-color-${name}`];
            // Keyed by token name, so a missing token names itself in the failure.
            expect({ [name]: value }).toEqual({ [name]: expect.stringMatching(/^#[0-9A-F]{6}$/i) });
            return value!;
        };

        it.each(SURFACES.flatMap((bg) => TEXT.map((fg) => [fg, bg])))("%s on %s reaches 4.5:1", (fg, bg) => {
            expect(contrast(token(fg), token(bg))).toBeGreaterThanOrEqual(4.5);
        });

        it.each(SURFACES.flatMap((bg) => BOUNDARIES.map((fg) => [fg, bg])))("%s on %s reaches 3:1", (fg, bg) => {
            expect(contrast(token(fg), token(bg))).toBeGreaterThanOrEqual(3);
        });

        it.each(SOLIDS)("text-on-solid-primary on %s reaches 4.5:1", (bg) => {
            expect(contrast(token("text-on-solid-primary"), token(bg))).toBeGreaterThanOrEqual(4.5);
        });

        it("has a legacy accent colour that carries white text", () => {
            // Element's older components always put white text on accent-color.
            expect(contrast(theme.colors!["accent-color"], "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
        });
    });

    it("sets Night's own-message bubble in the config, readable under body text", () => {
        const night = themes.find((t) => t.babacom?.id === "night")!;
        const bubble = night.colors?.["own-bubble-background"];
        expect(bubble).toMatch(/^#[0-9A-F]{6}$/i);
        const text = night.compound?.["--cpd-color-text-primary"];
        expect(contrast(text!, bubble!)).toBeGreaterThanOrEqual(4.5);
    });
});

describe("BabaCom theme stylesheets", () => {
    const dir = new URL("../res/css/babacom/", import.meta.url);

    it("use Compound tokens but leave their values to the config", () => {
        // A token set in a theme stylesheet would bypass the config, the theme previews and the contrast checks above.
        const tokensSetPerFile = Object.fromEntries(
            readdirSync(dir)
                .map((file) => [
                    file,
                    readFileSync(new URL(file, dir), "utf8").match(/(?<=^\s*)--cpd-[\w-]+(?=\s*:)/gm),
                ])
                .filter(([, tokens]) => tokens),
        );
        expect(tokensSetPerFile).toEqual({});
    });
});
