/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React, { type JSX, type ComponentType, type SVGAttributes } from "react";
import { IconButton, Text, Tooltip } from "@vector-im/compound-web";
import GroupIcon from "@vector-im/compound-design-tokens/assets/web/icons/group";
import PinIcon from "@vector-im/compound-design-tokens/assets/web/icons/pin";
import SearchIcon from "@vector-im/compound-design-tokens/assets/web/icons/search";
import ThreadsIcon from "@vector-im/compound-design-tokens/assets/web/icons/threads";
import VolumeOnIcon from "@vector-im/compound-design-tokens/assets/web/icons/volume-on";

import { type ViewModel, useViewModel } from "../../core/viewmodel";
import { useI18n } from "../../core/i18n/i18nContext";
import styles from "./ChannelHeaderView.module.css";

/** Which panel beside the channel is open, if any. */
export type ChannelHeaderPanel = "members" | "threads" | "pins" | null;

export interface ChannelHeaderViewSnapshot {
    /** The channel name. */
    name: string;
    kind: "text" | "voice";
    /** The channel topic, if it has one. */
    topic: string | null;
    /** The panel open beside the channel. */
    openPanel: ChannelHeaderPanel;
}

export interface ChannelHeaderViewActions {
    /** Open the channel's details. */
    openChannelInfo: () => void;
    toggleThreads: () => void;
    togglePins: () => void;
    toggleMemberList: () => void;
    /** Search the channel's messages. */
    search: () => void;
}

export type ChannelHeaderViewModel = ViewModel<ChannelHeaderViewSnapshot, ChannelHeaderViewActions>;

interface ChannelHeaderViewProps {
    vm: ChannelHeaderViewModel;
}

/**
 * A Discord-style header for a BabaCom server channel: "# name | topic" on the left, and buttons for threads, pinned
 * messages, the member list and search on the right.
 */
export function ChannelHeaderView({ vm }: Readonly<ChannelHeaderViewProps>): JSX.Element {
    const { translate: _t } = useI18n();
    const { name, kind, topic, openPanel } = useViewModel(vm);

    return (
        <header className={styles.header}>
            <button
                type="button"
                className={styles.title}
                onClick={vm.openChannelInfo}
                aria-label={_t("babacom_server|channel_header|info", { name })}
            >
                {kind === "voice" ? (
                    <VolumeOnIcon width={24} height={24} className={styles.kindIcon} aria-hidden />
                ) : (
                    <span className={styles.hash} aria-hidden>
                        #
                    </span>
                )}
                <Text as="h1" size="md" weight="semibold" className={styles.name}>
                    {name}
                </Text>
                {topic && (
                    <>
                        <span className={styles.divider} aria-hidden />
                        <Text as="span" size="sm" className={styles.topic} title={topic}>
                            {topic}
                        </Text>
                    </>
                )}
            </button>
            <div className={styles.actions}>
                <HeaderButton
                    Icon={ThreadsIcon}
                    label={_t("babacom_server|channel_header|threads")}
                    pressed={openPanel === "threads"}
                    onClick={vm.toggleThreads}
                />
                <HeaderButton
                    Icon={PinIcon}
                    label={_t("babacom_server|channel_header|pins")}
                    pressed={openPanel === "pins"}
                    onClick={vm.togglePins}
                />
                <HeaderButton
                    Icon={GroupIcon}
                    label={_t("babacom_server|channel_header|members")}
                    pressed={openPanel === "members"}
                    onClick={vm.toggleMemberList}
                />
                <HeaderButton
                    Icon={SearchIcon}
                    label={_t("babacom_server|channel_header|search", { name })}
                    onClick={vm.search}
                />
            </div>
        </header>
    );
}

interface HeaderButtonProps {
    Icon: ComponentType<SVGAttributes<SVGElement>>;
    label: string;
    /** Set for buttons that show or hide a panel. */
    pressed?: boolean;
    onClick: () => void;
}

function HeaderButton({ Icon, label, pressed, onClick }: Readonly<HeaderButtonProps>): JSX.Element {
    return (
        <Tooltip label={label}>
            <IconButton
                size="36px"
                aria-label={label}
                aria-pressed={pressed}
                className={pressed ? styles.pressed : undefined}
                onClick={onClick}
            >
                <Icon />
            </IconButton>
        </Tooltip>
    );
}
