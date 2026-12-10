/*
 * Copyright 2024 New Vector Ltd.
 * Copyright 2024 The Matrix.org Foundation C.I.C.
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR GPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React, { type JSX, useEffect, useMemo } from "react";
import { InlineField, ToggleControl, Label, Root } from "@vector-im/compound-web";
import { ThemePreviewView, useCreateAutoDisposedViewModel } from "@element-hq/web-shared-components";

import { _t } from "../../../languageHandler";
import { SettingsSubsection } from "./shared/SettingsSubsection";
import ThemeWatcher from "../../../settings/watchers/ThemeWatcher";
import SettingsStore from "../../../settings/SettingsStore";
import { SettingLevel } from "../../../settings/SettingLevel";
import dis from "../../../dispatcher/dispatcher";
import { type RecheckThemePayload } from "../../../dispatcher/payloads/RecheckThemePayload";
import { Action } from "../../../dispatcher/actions";
import { useTheme } from "../../../hooks/useTheme";
import {
    findHighContrastTheme,
    getBabacomLayout,
    getCompoundTokens,
    getOrderedThemes,
    type CustomTheme as CustomThemeType,
    type ITheme,
} from "../../../theme";
import { useSettingValue } from "../../../hooks/useSettings";
import SdkConfig from "../../../SdkConfig";
import { ThemePreviewViewModel } from "../../../viewmodels/settings/ThemePreviewViewModel";

/**
 * Panel to choose the theme
 */
export function ThemeChoicePanel(): JSX.Element {
    const themeState = useTheme();
    const themeWatcher = useMemo(() => new ThemeWatcher(), []);

    return (
        <SettingsSubsection heading={_t("common|theme")} legacy={false} data-testid="themePanel">
            {themeWatcher.isSystemThemeSupported() && (
                <SystemTheme systemThemeActivated={themeState.systemThemeActivated} />
            )}
            <ThemeSelectors theme={themeState.theme} disabled={themeState.systemThemeActivated} />
        </SettingsSubsection>
    );
}

/**
 * Component to toggle the system theme
 */
interface SystemThemeProps {
    /* Whether the system theme is activated */
    systemThemeActivated: boolean;
}

/**
 * Component to toggle the system theme
 */
function SystemTheme({ systemThemeActivated }: SystemThemeProps): JSX.Element {
    return (
        <Root
            onChange={async (evt) => {
                const checked = new FormData(evt.currentTarget).get("systemTheme") === "on";
                await SettingsStore.setValue("use_system_theme", null, SettingLevel.DEVICE, checked);
                dis.dispatch<RecheckThemePayload>({ action: Action.RecheckTheme });
            }}
        >
            <InlineField
                name="systemTheme"
                control={<ToggleControl name="systemTheme" defaultChecked={systemThemeActivated} />}
            >
                <Label>{SettingsStore.getDisplayName("use_system_theme")}</Label>
            </InlineField>
        </Root>
    );
}

/**
 * Component to select the theme
 */
interface ThemeSelectorProps {
    /* The current theme */
    theme: string;
    /* The theme can't be selected */
    disabled: boolean;
}

/**
 * Component to select the theme
 */
function ThemeSelectors({ theme, disabled }: ThemeSelectorProps): JSX.Element {
    const themes = useThemes();

    return (
        <Root className="mx_ThemeChoicePanel_ThemeSelectors">
            {themes.map((_theme) => (
                <ThemeCard
                    key={_theme.id}
                    theme={_theme}
                    checked={!disabled && theme === _theme.id}
                    disabled={disabled}
                />
            ))}
        </Root>
    );
}

interface ThemeCardProps {
    theme: ITheme & { isDark: boolean; tokens?: Record<string, string> };
    checked: boolean;
    disabled: boolean;
}

/**
 * One preview card. The view model is created once, so the state the panel owns is pushed into it.
 */
function ThemeCard({ theme, checked, disabled }: ThemeCardProps): JSX.Element {
    const vm = useCreateAutoDisposedViewModel(
        () =>
            new ThemePreviewViewModel({
                id: theme.id,
                name: theme.name,
                layout: getBabacomLayout(theme.id)?.layout ?? "group",
                isDark: theme.isDark,
                tokens: theme.tokens,
                checked,
                disabled,
            }),
    );
    useEffect(() => vm.update({ checked, disabled }), [vm, checked, disabled]);
    return <ThemePreviewView vm={vm} />;
}

/**
 * Return all the available themes
 */
function useThemes(): Array<ITheme & { isDark: boolean; tokens?: Record<string, string> }> {
    const customThemes = useSettingValue("custom_themes");
    return useMemo(() => {
        // Put the custom theme into a map
        // To easily find the theme by name when going through the themes list
        const checkedCustomThemes = customThemes || [];
        const customThemeMap = checkedCustomThemes.reduce(
            (map, theme) => map.set(theme.name, theme),
            new Map<string, CustomThemeType>(),
        );

        const themes = getOrderedThemes();
        // Separate the built-in themes from the custom themes
        // To insert the high contrast theme between them
        const builtInThemes = themes.filter((theme) => !customThemeMap.has(theme.name));
        const otherThemes = themes.filter((theme) => customThemeMap.has(theme.name));

        // Only the custom themes are offered when the build asks for it, so no high contrast theme either.
        const highContrastTheme = SdkConfig.get("custom_themes_only") ? undefined : makeHighContrastTheme();
        if (highContrastTheme) builtInThemes.push(highContrastTheme);

        const allThemes = builtInThemes.concat(otherThemes);

        // Check if the themes are dark
        return allThemes.map((theme) => {
            const customTheme = customThemeMap.get(theme.name);
            const isDark = (customTheme ? customTheme.is_dark : theme.id.includes("dark")) || false;
            const tokens = customTheme?.compound ? getCompoundTokens(customTheme.compound) : undefined;
            return { ...theme, isDark, tokens };
        });
    }, [customThemes]);
}

/**
 * Create the light high contrast theme
 */
function makeHighContrastTheme(): ITheme | undefined {
    const lightHighContrastId = findHighContrastTheme("light");
    if (lightHighContrastId) {
        return {
            name: _t("settings|appearance|high_contrast"),
            id: lightHighContrastId,
        };
    }
}
