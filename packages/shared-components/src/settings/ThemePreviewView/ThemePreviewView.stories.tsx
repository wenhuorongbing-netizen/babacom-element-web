/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React from "react";
import { type Meta, type StoryObj } from "@storybook/react-vite";
import { Root } from "@vector-im/compound-web";
import { fn } from "storybook/test";

import { ThemePreviewView, type ThemePreviewViewSnapshot } from "./ThemePreviewView";
import { useMockedViewModel } from "../../core/viewmodel";

type Props = ThemePreviewViewSnapshot & { select: () => void };

const Wrapper = ({ select, ...state }: Props) => (
    <Root style={{ width: 220 }}>
        <ThemePreviewView vm={useMockedViewModel(state, { select })} />
    </Root>
);

const meta = {
    title: "Settings/ThemePreviewView",
    component: Wrapper,
    args: {
        name: "Ember Den",
        layout: "group",
        isDark: true,
        checked: false,
        disabled: false,
        select: fn(),
    },
} satisfies Meta<typeof Wrapper>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Each theme's own tokens, as the settings panel passes them, so the card does not take the active theme's. */
const ember = {
    "--cpd-color-bg-canvas-default": "#1C1712",
    "--cpd-color-bg-subtle-secondary": "#15110D",
    "--cpd-color-bg-subtle-primary": "#3A2C20",
    "--cpd-color-bg-action-primary-rest": "#E8833A",
    "--cpd-color-text-primary": "#F3EDE4",
    "--cpd-color-text-secondary": "#B8AA99",
};

export const Modern: Story = { args: { tokens: ember, checked: true } };

export const Ink: Story = {
    args: {
        name: "Ink",
        isDark: false,
        tokens: {
            "--cpd-color-bg-canvas-default": "#F4F3EE",
            "--cpd-color-bg-subtle-secondary": "#E9E8E1",
            "--cpd-color-bg-subtle-primary": "#E4E3DB",
            "--cpd-color-bg-action-primary-rest": "#141412",
            "--cpd-color-text-primary": "#141412",
            "--cpd-color-text-secondary": "#5E5D57",
        },
    },
};

export const Irc: Story = {
    args: {
        name: "Signal",
        layout: "irc",
        tokens: {
            "--cpd-color-bg-canvas-default": "#111417",
            "--cpd-color-bg-subtle-secondary": "#0C0F11",
            "--cpd-color-bg-subtle-primary": "#181C20",
            "--cpd-color-bg-action-primary-rest": "#C6F24E",
            "--cpd-color-text-primary": "#E9ECEE",
            "--cpd-color-text-secondary": "#A3ACB4",
        },
    },
};

export const Bubble: Story = {
    args: {
        name: "Night",
        layout: "bubble",
        tokens: {
            "--cpd-color-bg-canvas-default": "#0E1014",
            "--cpd-color-bg-subtle-secondary": "#08090B",
            "--cpd-color-bg-subtle-primary": "#171A20",
            "--cpd-color-bg-action-primary-rest": "#62F2C4",
            "--cpd-color-text-primary": "#F1F2F5",
            "--cpd-color-text-secondary": "#A3A9B5",
        },
    },
};

/** Element's own light theme has no tokens of its own: the card takes Compound's defaults. */
export const WithoutTokens: Story = { args: { name: "Light", isDark: false } };

/** While the system theme is followed, no card can be chosen. */
export const Disabled: Story = { args: { tokens: ember, disabled: true } };
