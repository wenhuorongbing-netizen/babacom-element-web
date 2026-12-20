/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React, { type JSX } from "react";
import classNames from "classnames";
import { Avatar, Text } from "@vector-im/compound-web";
import PlusIcon from "@vector-im/compound-design-tokens/assets/web/icons/plus";
import UserProfileIcon from "@vector-im/compound-design-tokens/assets/web/icons/user-profile";

import { type ViewModel, useViewModel } from "../../core/viewmodel";
import { useI18n } from "../../core/i18n/i18nContext";
import { type SidebarUser, SidebarUserPanel } from "../../babacom-server/SidebarUserPanel";
import { type HomePresence, PRESENCE_LABELS, PresenceAvatar } from "../PresenceAvatar";
import styles from "./HomeSidebarView.module.css";

/** One conversation in the home sidebar: a direct message, or a group chat outside any server. */
export interface HomeConversation {
    /** The room ID. */
    id: string;
    name: string;
    avatarUrl?: string;
    /** For a direct message, the other person's Matrix ID and whether they are around. */
    dm: { userId: string; presence: HomePresence } | null;
    /** How many people are in a group chat. */
    memberCount: number;
    /** Whether the person has been invited and has not answered yet. */
    invited: boolean;
    selected: boolean;
    unread: boolean;
    /** Mentions, and every message in a direct message, waiting: a red count. Other unread shows a dot. */
    mentions: number;
}

/** Display state of the home sidebar. */
export interface HomeSidebarViewSnapshot {
    /** Whether the friends page is open, which happens whenever no conversation is. */
    friendsSelected: boolean;
    /** Friend requests waiting for the person's answer. */
    incomingRequests: number;
    conversations: HomeConversation[];
    user: SidebarUser;
}

/** What the home sidebar can ask for. */
export interface HomeSidebarViewActions {
    openFriends: () => void;
    openConversation: (roomId: string) => void;
    /** Pick people to start a direct message with. */
    startConversation: () => void;
    /** Find a conversation or a person. */
    search: () => void;
    openUserSettings: () => void;
}

/** The home sidebar's data and actions. */
export type HomeSidebarViewModel = ViewModel<HomeSidebarViewSnapshot, HomeSidebarViewActions>;

/**
 * The column next to the server bar on the home screen, laid out like Discord: a search button, the friends page,
 * then the direct messages with the most recent first, then the signed-in person at the bottom.
 */
export function HomeSidebarView({ vm }: { vm: HomeSidebarViewModel }): JSX.Element {
    const { friendsSelected, incomingRequests, conversations, user } = useViewModel(vm);
    const { translate: _t } = useI18n();

    return (
        <nav className={styles.sidebar} aria-label={_t("babacom_home|sidebar|label")}>
            <div className={styles.searchBar}>
                <button type="button" className={styles.search} onClick={vm.search}>
                    <Text as="span" size="sm" className={styles.ellipsis}>
                        {_t("babacom_home|sidebar|search")}
                    </Text>
                </button>
            </div>

            <div className={styles.scroller}>
                <button
                    type="button"
                    className={classNames(styles.row, styles.friends, { [styles.selected]: friendsSelected })}
                    aria-current={friendsSelected ? "page" : undefined}
                    onClick={vm.openFriends}
                >
                    <UserProfileIcon width={24} height={24} className={styles.friendsIcon} />
                    <Text as="span" size="md" weight="semibold" className={styles.ellipsis}>
                        {_t("babacom_home|sidebar|friends")}
                    </Text>
                    {incomingRequests > 0 && (
                        <span
                            className={styles.badge}
                            aria-label={_t("babacom_home|sidebar|requests", { count: incomingRequests })}
                        >
                            {incomingRequests}
                        </span>
                    )}
                </button>

                <div className={styles.heading}>
                    <Text as="h2" size="xs" weight="semibold" className={styles.headingText}>
                        {_t("babacom_home|sidebar|direct_messages")}
                    </Text>
                    <button
                        type="button"
                        className={styles.addButton}
                        aria-label={_t("babacom_home|sidebar|start_conversation")}
                        title={_t("babacom_home|sidebar|start_conversation")}
                        onClick={vm.startConversation}
                    >
                        <PlusIcon width={16} height={16} />
                    </button>
                </div>

                {conversations.length === 0 ? (
                    <Text size="sm" className={styles.empty}>
                        {_t("babacom_home|sidebar|empty")}
                    </Text>
                ) : (
                    <ul className={styles.list} aria-label={_t("babacom_home|sidebar|direct_messages")}>
                        {conversations.map((conversation) => (
                            <ConversationRow key={conversation.id} conversation={conversation} vm={vm} />
                        ))}
                    </ul>
                )}
            </div>

            <SidebarUserPanel user={user} onOpenSettings={vm.openUserSettings} />
        </nav>
    );
}

/** One direct message or group chat. */
function ConversationRow({
    conversation,
    vm,
}: {
    conversation: HomeConversation;
    vm: HomeSidebarViewModel;
}): JSX.Element {
    const { translate: _t } = useI18n();
    const { id, name, avatarUrl, dm, memberCount, invited, selected, unread, mentions } = conversation;

    // The Matrix ID tells people apart when display names repeat; a group shows how many are in it
    let detail: string;
    if (invited) detail = _t("babacom_home|sidebar|invited");
    else if (dm) detail = dm.userId;
    else detail = _t("babacom_home|sidebar|members", { count: memberCount });

    const parts = [name, detail];
    if (dm) parts.push(_t(PRESENCE_LABELS[dm.presence]));
    if (mentions > 0) parts.push(_t("babacom_home|sidebar|notifications", { count: mentions }));
    else if (unread) parts.push(_t("babacom_home|sidebar|unread"));

    return (
        <li>
            <button
                type="button"
                className={classNames(styles.row, { [styles.selected]: selected, [styles.unread]: unread })}
                aria-current={selected ? "page" : undefined}
                aria-label={parts.join(", ")}
                onClick={() => vm.openConversation(id)}
            >
                {dm ? (
                    <PresenceAvatar
                        id={dm.userId}
                        name={name}
                        avatarUrl={avatarUrl}
                        presence={dm.presence}
                        size="32px"
                    />
                ) : (
                    <Avatar id={id} name={name} src={avatarUrl} type="round" size="32px" />
                )}
                <span className={styles.text}>
                    <Text
                        as="span"
                        size="md"
                        weight={unread || selected ? "semibold" : "regular"}
                        className={styles.ellipsis}
                    >
                        {name}
                    </Text>
                    <Text as="span" size="xs" className={classNames(styles.ellipsis, styles.detail)}>
                        {detail}
                    </Text>
                </span>
                {mentions > 0 && (
                    <span className={styles.badge} aria-hidden="true">
                        {mentions}
                    </span>
                )}
                {unread && mentions === 0 && <span className={styles.dot} aria-hidden="true" />}
            </button>
        </li>
    );
}
