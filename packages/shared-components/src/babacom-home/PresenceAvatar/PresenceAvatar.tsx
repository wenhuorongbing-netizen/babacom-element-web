/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React, { type JSX } from "react";
import classNames from "classnames";
import { Avatar } from "@vector-im/compound-web";

import { _td } from "../../core/i18n/i18n";
import styles from "./PresenceAvatar.module.css";

/** Whether a person is around: online, idle (away) or offline. */
export type HomePresence = "online" | "idle" | "offline";

/** Presence in words, so the dot's colour is never the only cue. */
export const PRESENCE_LABELS = {
    online: _td("babacom_home|presence|online"),
    idle: _td("babacom_home|presence|idle"),
    offline: _td("babacom_home|presence|offline"),
} as const;

interface PresenceAvatarProps {
    id: string;
    name: string;
    avatarUrl?: string;
    /** Shown as a dot on the avatar; the caller also says it in words, so colour is never the only cue. */
    presence: HomePresence | null;
    size: "32px" | "36px";
}

/** An avatar with Discord's presence dot in its corner. */
export function PresenceAvatar({ id, name, avatarUrl, presence, size }: PresenceAvatarProps): JSX.Element {
    return (
        <span className={styles.wrapper}>
            <Avatar id={id} name={name} src={avatarUrl} type="round" size={size} />
            {presence && <span className={classNames(styles.dot, styles[presence])} aria-hidden="true" />}
        </span>
    );
}
