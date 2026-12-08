/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import { logger } from "matrix-js-sdk/src/logger";

import SettingsStore from "./settings/SettingsStore";
import { SettingLevel } from "./settings/SettingLevel";
import type { Layout } from "./settings/enums/Layout";
import { getBabacomLayout } from "./theme";

/**
 * BabaCom themes come with a message layout. While `babacom.layoutFollowsTheme` is on, a theme change writes that
 * layout into Element's own `layout` and `useCompactLayout` settings, so nothing downstream knows about themes. The
 * user turns following off by choosing a layout themselves.
 */

/** Write the theme's layout and compact flag, unless the user stopped following the theme or the theme names none. */
export async function applyThemeLayout(themeId: string): Promise<void> {
    if (!SettingsStore.getValue("babacom.layoutFollowsTheme")) return;
    const themeLayout = getBabacomLayout(themeId);
    if (!themeLayout) return;
    await SettingsStore.setValue("layout", null, SettingLevel.DEVICE, themeLayout.layout as Layout);
    // Written even where the layout hides it (see IncompatibleController), so Modern shows it again later.
    await SettingsStore.setValue("useCompactLayout", null, SettingLevel.DEVICE, themeLayout.compact);
}

/**
 * Listener for the app's ThemeWatcher change event: applies the new theme's layout. A failed write is logged, not
 * thrown, so it never blocks the theme change itself.
 */
export function onThemeChange(themeId: string): void {
    applyThemeLayout(themeId).catch((e) => logger.warn("Could not apply the theme's layout", e));
}

/** Turn following on or off. Turning it on applies the current theme's layout straight away. */
export async function setFollowingTheme(follow: boolean, currentThemeId: string): Promise<void> {
    await SettingsStore.setValue("babacom.layoutFollowsTheme", null, SettingLevel.DEVICE, follow);
    if (follow) await applyThemeLayout(currentThemeId);
}

/** The user chose a message layout: it is theirs now, so the theme stops setting it. */
export async function setLayoutByHand(layout: Layout): Promise<void> {
    await SettingsStore.setValue("babacom.layoutFollowsTheme", null, SettingLevel.DEVICE, false);
    await SettingsStore.setValue("layout", null, SettingLevel.DEVICE, layout);
}

/** The user flipped the compact switch: likewise theirs now. */
export async function setCompactByHand(compact: boolean): Promise<void> {
    await SettingsStore.setValue("babacom.layoutFollowsTheme", null, SettingLevel.DEVICE, false);
    await SettingsStore.setValue("useCompactLayout", null, SettingLevel.DEVICE, compact);
}
