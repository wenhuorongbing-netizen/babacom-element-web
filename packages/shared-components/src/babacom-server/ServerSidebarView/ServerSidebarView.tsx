/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React, { type JSX, useState } from "react";
import classNames from "classnames";
import { Avatar, Menu, MenuItem, Separator, Text } from "@vector-im/compound-web";
import ChevronDownIcon from "@vector-im/compound-design-tokens/assets/web/icons/chevron-down";
import CloseIcon from "@vector-im/compound-design-tokens/assets/web/icons/close";
import LeaveIcon from "@vector-im/compound-design-tokens/assets/web/icons/leave";
import PlusIcon from "@vector-im/compound-design-tokens/assets/web/icons/plus";
import SettingsIcon from "@vector-im/compound-design-tokens/assets/web/icons/settings";
import UserAddIcon from "@vector-im/compound-design-tokens/assets/web/icons/user-add";
import VolumeOnIcon from "@vector-im/compound-design-tokens/assets/web/icons/volume-on";

import { type ViewModel, useViewModel } from "../../core/viewmodel";
import { useI18n } from "../../core/i18n/i18nContext";
import styles from "./ServerSidebarView.module.css";

/** Someone connected to a voice channel. */
export interface ServerSidebarParticipant {
    /** Matrix ID. */
    id: string;
    name: string;
    avatarUrl?: string;
}

/** One channel row. */
export interface ServerSidebarChannel {
    /** Room ID. */
    id: string;
    name: string;
    kind: "text" | "voice";
    /** Whether this channel is open. */
    selected: boolean;
    /** Whether it has messages the person has not read. */
    unread: boolean;
    /** Unread mentions of the person, 0 for none. */
    mentions: number;
    /** People connected to a voice channel, empty for text channels. */
    participants: ServerSidebarParticipant[];
}

/** A category and its channels. */
export interface ServerSidebarCategory {
    /** The category id, or null for channels in no category, which show without a heading. */
    id: string | null;
    name: string | null;
    /** Collapsed categories show only the open channel and unread channels, as on Discord. */
    collapsed: boolean;
    channels: ServerSidebarChannel[];
}

/** Display state of a server's channel sidebar. */
export interface ServerSidebarViewSnapshot {
    serverName: string;
    categories: ServerSidebarCategory[];
    /** Whether the person may create and arrange channels and categories. */
    canManageChannels: boolean;
    /** Whether the person may invite others. */
    canInvite: boolean;
    /** The signed-in person, shown in the panel at the bottom. */
    user: { id: string; name: string; avatarUrl?: string };
}

/** What the sidebar can ask for. */
export interface ServerSidebarViewActions {
    openChannel: (channelId: string) => void;
    toggleCategory: (categoryId: string) => void;
    /** Create a channel, in a category when one is given. */
    createChannel: (categoryId: string | null) => void;
    createCategory: () => void;
    invite: () => void;
    openServerSettings: () => void;
    leaveServer: () => void;
    openUserSettings: () => void;
}

/** The server sidebar's data and actions. */
export type ServerSidebarViewModel = ViewModel<ServerSidebarViewSnapshot, ServerSidebarViewActions>;

/**
 * The column next to the server bar while a BabaCom server is open, laid out like Discord: the server name with
 * its menu on top, then the channels grouped in collapsible categories, then the signed-in person at the bottom.
 * Voice channels list who is connected under them.
 */
export function ServerSidebarView({ vm }: { vm: ServerSidebarViewModel }): JSX.Element {
    const { serverName, categories, canManageChannels, canInvite, user } = useViewModel(vm);
    const { translate: _t } = useI18n();
    const [menuOpen, setMenuOpen] = useState(false);

    const trigger = (
        <button
            type="button"
            className={styles.header}
            aria-label={_t("babacom_server|sidebar|server_menu", { serverName })}
        >
            <Text as="span" size="md" weight="semibold" className={styles.serverName}>
                {serverName}
            </Text>
            {menuOpen ? <CloseIcon width={20} height={20} /> : <ChevronDownIcon width={20} height={20} />}
        </button>
    );

    return (
        <nav className={styles.sidebar} aria-label={_t("babacom_server|sidebar|label", { serverName })}>
            <Menu
                open={menuOpen}
                onOpenChange={setMenuOpen}
                title={serverName}
                showTitle={false}
                trigger={trigger}
                align="start"
                side="bottom"
            >
                {canInvite && (
                    <MenuItem Icon={UserAddIcon} label={_t("babacom_server|sidebar|invite")} onSelect={vm.invite} />
                )}
                <MenuItem
                    Icon={SettingsIcon}
                    label={_t("babacom_server|sidebar|server_settings")}
                    onSelect={vm.openServerSettings}
                />
                {canManageChannels && (
                    <>
                        <MenuItem
                            Icon={PlusIcon}
                            label={_t("babacom_server|sidebar|create_channel")}
                            onSelect={() => vm.createChannel(null)}
                        />
                        <MenuItem
                            Icon={PlusIcon}
                            label={_t("babacom_server|sidebar|create_category")}
                            onSelect={vm.createCategory}
                        />
                    </>
                )}
                <Separator />
                <MenuItem
                    Icon={LeaveIcon}
                    kind="critical"
                    label={_t("babacom_server|sidebar|leave")}
                    onSelect={vm.leaveServer}
                />
            </Menu>

            <div className={styles.channels}>
                {categories.map((category) => (
                    <CategorySection
                        key={category.id ?? "uncategorised"}
                        category={category}
                        canManageChannels={canManageChannels}
                        vm={vm}
                    />
                ))}
            </div>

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
                    onClick={vm.openUserSettings}
                >
                    <SettingsIcon width={20} height={20} />
                </button>
            </div>
        </nav>
    );
}

interface CategorySectionProps {
    category: ServerSidebarCategory;
    canManageChannels: boolean;
    vm: ServerSidebarViewModel;
}

/** A category heading and its channels; channels in no category have no heading. */
function CategorySection({ category, canManageChannels, vm }: CategorySectionProps): JSX.Element {
    const { translate: _t } = useI18n();
    const { id, name, collapsed } = category;
    const channels = collapsed ? category.channels.filter((c) => c.selected || c.unread) : category.channels;
    const listId = `babacom-category-${id ?? "none"}`;

    return (
        <section className={styles.category} aria-label={name ?? undefined}>
            {id !== null && (
                <div className={styles.categoryHeading}>
                    <button
                        type="button"
                        className={styles.categoryToggle}
                        aria-expanded={!collapsed}
                        aria-controls={listId}
                        onClick={() => vm.toggleCategory(id)}
                    >
                        <ChevronDownIcon
                            width={16}
                            height={16}
                            className={classNames(styles.chevron, { [styles.chevronCollapsed]: collapsed })}
                        />
                        <Text as="span" size="xs" weight="semibold" className={styles.ellipsis}>
                            {name}
                        </Text>
                    </button>
                    {canManageChannels && (
                        <button
                            type="button"
                            className={styles.addChannel}
                            aria-label={_t("babacom_server|sidebar|create_channel_in", { category: name ?? "" })}
                            onClick={() => vm.createChannel(id)}
                        >
                            <PlusIcon width={16} height={16} />
                        </button>
                    )}
                </div>
            )}
            <ul id={listId} className={styles.channelList}>
                {channels.map((channel) => (
                    <ChannelRow key={channel.id} channel={channel} vm={vm} />
                ))}
            </ul>
        </section>
    );
}

/** One channel, with the people connected to it when it is a voice channel. */
function ChannelRow({ channel, vm }: { channel: ServerSidebarChannel; vm: ServerSidebarViewModel }): JSX.Element {
    const { translate: _t } = useI18n();
    const { id, name, kind, selected, unread, mentions, participants } = channel;

    let label = name;
    if (mentions > 0) label = _t("babacom_server|sidebar|channel_mentions", { name, count: mentions });
    else if (unread) label = _t("babacom_server|sidebar|channel_unread", { name });

    return (
        <li>
            <button
                type="button"
                className={classNames(styles.channel, { [styles.selected]: selected, [styles.unread]: unread })}
                aria-current={selected ? "page" : undefined}
                aria-label={label}
                onClick={() => vm.openChannel(id)}
            >
                {kind === "voice" ? (
                    <VolumeOnIcon width={20} height={20} className={styles.channelIcon} />
                ) : (
                    <span className={styles.channelIcon} aria-hidden="true">
                        #
                    </span>
                )}
                <Text
                    as="span"
                    size="md"
                    weight={unread || selected ? "semibold" : "regular"}
                    className={styles.ellipsis}
                >
                    {name}
                </Text>
                {mentions > 0 && (
                    <span className={styles.mentions} aria-hidden="true">
                        {mentions}
                    </span>
                )}
            </button>
            {participants.length > 0 && (
                <ul className={styles.participants} aria-label={_t("babacom_server|sidebar|connected", { name })}>
                    {participants.map((p) => (
                        <li key={p.id} className={styles.participant} title={p.id}>
                            <Avatar id={p.id} name={p.name} src={p.avatarUrl} type="round" size="24px" />
                            <Text as="span" size="sm" className={styles.ellipsis}>
                                {p.name}
                            </Text>
                        </li>
                    ))}
                </ul>
            )}
        </li>
    );
}
