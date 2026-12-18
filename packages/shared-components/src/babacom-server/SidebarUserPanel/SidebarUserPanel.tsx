/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React, { type JSX } from "react";
import classNames from "classnames";
import { Avatar, Text } from "@vector-im/compound-web";
import SettingsIcon from "@vector-im/compound-design-tokens/assets/web/icons/settings";

import { useI18n } from "../../core/i18n/i18nContext";
import styles from "./SidebarUserPanel.module.css";

/** The signed-in person as the sidebars show them. */
export interface SidebarUser {
    id: string;
    name: string;
    avatarUrl?: string;
}

interface SidebarUserPanelProps {
    user: SidebarUser;
    /** Open the person's own settings. */
    onOpenSettings: () => void;
}

/**
 * The signed-in person at the bottom of the server and home sidebars, as on Discord: avatar, name and Matrix ID,
 * and a button to their settings.
 */
export function SidebarUserPanel({ user, onOpenSettings }: SidebarUserPanelProps): JSX.Element {
    const { translate: _t } = useI18n();
    return (
        <div className={styles.userPanel}>
            <Avatar id={user.id} name={user.name} src={user.avatarUrl} type="round" size="32px" />
            <div className={styles.userText}>
                <Text as="span" size="sm" weight="semibold" className={styles.ellipsis}>
                    {user.name}
                </Text>
                <Text as="span" size="xs" className={classNames(styles.ellipsis, styles.muted)}>
                    {user.id}
                </Text>
            </div>
            <button
                type="button"
                className={styles.iconButton}
                aria-label={_t("babacom_server|sidebar|user_settings")}
                onClick={onOpenSettings}
            >
                <SettingsIcon width={20} height={20} />
            </button>
        </div>
    );
}
