/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React, { type CSSProperties, type JSX } from "react";
import { Field, Label, RadioControl } from "@vector-im/compound-web";
import classNames from "classnames";

import { type ViewModel, useViewModel } from "../../core/viewmodel";
import styles from "./ThemePreviewView.module.css";

/** The message layouts a preview can draw. */
export type ThemePreviewLayout = "group" | "irc" | "bubble";

/** Display state of one theme choice. */
export interface ThemePreviewViewSnapshot {
    /** The theme's name, which is also the radio's accessible name. */
    name: string;
    /** The message layout the theme comes with, drawn in the preview. */
    layout: ThemePreviewLayout;
    /** Whether the theme is a dark one, which decides the Compound theme the card sits in. */
    isDark: boolean;
    /** The theme's own Compound tokens, so the card shows its colours whichever theme is active. */
    tokens?: Record<string, string>;
    checked: boolean;
    disabled: boolean;
}

interface ThemePreviewViewActions {
    /** Choose this theme. */
    select: () => void;
}

/** A theme choice's data and actions. */
export type ThemePreviewViewModel = ViewModel<ThemePreviewViewSnapshot> & ThemePreviewViewActions;

/** Name shared by the cards, so that they form one radio group. */
const GROUP_NAME = "themeSelector";

/** Line widths of the sample messages, in percent. They are fixed so that a theme always looks the same. */
const ROWS = [
    { id: "a", name: 28, text: 86 },
    { id: "b", name: 22, text: 94 },
    { id: "c", name: 32, text: 70 },
    { id: "d", name: 24, text: 80 },
];
const BUBBLES: { id: string; own: boolean; width: number }[] = [
    { id: "a", own: false, width: 52 },
    { id: "b", own: false, width: 38 },
    { id: "c", own: true, width: 46 },
    { id: "d", own: false, width: 58 },
];

const wide = (percent: number): CSSProperties => ({ width: `${percent}%` });

function Sample({ layout }: { layout: ThemePreviewLayout }): JSX.Element {
    return (
        <span className={styles.sample} data-layout={layout} aria-hidden="true">
            <span className={styles.rail}>
                <span className={styles.railLine} />
                <span className={styles.railLine} />
                <span className={styles.railLine} />
            </span>
            <span className={styles.timeline}>
                {layout === "bubble"
                    ? BUBBLES.map(({ id, own, width }) => (
                          <span
                              key={id}
                              className={classNames(styles.bubble, { [styles.own]: own })}
                              style={wide(width)}
                          />
                      ))
                    : ROWS.map(({ id, name, text }) => (
                          <span key={id} className={styles.row}>
                              <span className={styles.time} />
                              <span className={styles.name} style={layout === "group" ? wide(name) : undefined} />
                              <span className={styles.text} style={wide(text)} />
                          </span>
                      ))}
            </span>
        </span>
    );
}

/**
 * One theme as a radio card: a small preview of its colours and message layout, and its name.
 * Must sit inside a Compound `Root` form, which Compound's radio control requires. The cards of one picker share it.
 */
export function ThemePreviewView({ vm }: { vm: ThemePreviewViewModel }): JSX.Element {
    const { name, layout, isDark, tokens, checked, disabled } = useViewModel(vm);

    return (
        <Field
            name={GROUP_NAME}
            className={classNames(styles.card, isDark ? "cpd-theme-dark" : "cpd-theme-light", {
                [styles.checked]: checked,
                [styles.disabled]: disabled,
            })}
            // The card shows its own theme, so the active theme's token overrides must skip it.
            data-theme-preview=""
            style={tokens}
        >
            <Label className={styles.content}>
                <Sample layout={layout} />
                <span className={styles.footer}>
                    <RadioControl
                        name={GROUP_NAME}
                        checked={checked}
                        disabled={disabled}
                        onChange={() => vm.select()}
                    />
                    <span className={styles.label}>{name}</span>
                </span>
            </Label>
        </Field>
    );
}
