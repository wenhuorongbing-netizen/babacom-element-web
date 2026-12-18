/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React, { type ComponentType, type JSX, type SVGAttributes } from "react";
import classNames from "classnames";
import { Button, Form, IconButton, Text, Tooltip } from "@vector-im/compound-web";
import ChatIcon from "@vector-im/compound-design-tokens/assets/web/icons/chat";
import CheckIcon from "@vector-im/compound-design-tokens/assets/web/icons/check";
import CloseIcon from "@vector-im/compound-design-tokens/assets/web/icons/close";
import UserProfileIcon from "@vector-im/compound-design-tokens/assets/web/icons/user-profile";

import { type ViewModel, useViewModel } from "../../core/viewmodel";
import { useI18n } from "../../core/i18n/i18nContext";
import { _td } from "../../core/i18n/i18n";
import { type HomePresence, PRESENCE_LABELS, PresenceAvatar } from "../PresenceAvatar";
import styles from "./FriendsView.module.css";

/** The tabs of the friends page, as on Discord. */
export type FriendsTab = "online" | "all" | "pending" | "blocked" | "add";

/** One person on the friends page. */
export interface FriendsPerson {
    userId: string;
    name: string;
    avatarUrl?: string;
    presence: HomePresence;
    /** On the pending tab: whether they asked the person, or the person asked them. */
    request: "incoming" | "outgoing" | null;
    /** Whether an answer for this person is on its way, which disables their buttons. */
    busy: boolean;
}

/** Where sending a friend request stands. */
export type AddFriendState = "idle" | "sending" | "sent" | "invalid" | "notFound" | "self" | "already" | "failed";

/** Display state of the friends page. */
export interface FriendsViewSnapshot {
    tab: FriendsTab;
    /** The people on the open tab. */
    people: FriendsPerson[];
    /** Requests waiting for the person's answer, counted on the pending tab. */
    incomingRequests: number;
    addFriend: {
        /** The Matrix ID as typed. */
        userId: string;
        state: AddFriendState;
        /** Who the last request went to, for the confirmation. */
        sentTo: string | null;
        /** A Matrix ID on this homeserver, shown as an example. */
        example: string;
    };
}

/** What the friends page can ask for. */
export interface FriendsViewActions {
    setTab: (tab: FriendsTab) => void;
    /** Open the direct message with someone. */
    message: (userId: string) => void;
    accept: (userId: string) => void;
    decline: (userId: string) => void;
    cancelRequest: (userId: string) => void;
    unblock: (userId: string) => void;
    setAddFriendId: (userId: string) => void;
    sendFriendRequest: () => void;
}

/** The friends page's data and actions. */
export type FriendsViewModel = ViewModel<FriendsViewSnapshot, FriendsViewActions>;

const LIST_TABS = [
    ["online", _td("babacom_home|friends|tab_online")],
    ["all", _td("babacom_home|friends|tab_all")],
    ["pending", _td("babacom_home|friends|tab_pending")],
    ["blocked", _td("babacom_home|friends|tab_blocked")],
] as const;

const COUNT_LABELS = {
    online: _td("babacom_home|friends|count_online"),
    all: _td("babacom_home|friends|count_all"),
    pending: _td("babacom_home|friends|count_pending"),
    blocked: _td("babacom_home|friends|count_blocked"),
} as const;

const EMPTY_LABELS = {
    online: _td("babacom_home|friends|empty_online"),
    all: _td("babacom_home|friends|empty_all"),
    pending: _td("babacom_home|friends|empty_pending"),
    blocked: _td("babacom_home|friends|empty_blocked"),
} as const;

const ADD_FRIEND_ERRORS = {
    invalid: _td("babacom_home|friends|add_invalid"),
    notFound: _td("babacom_home|friends|add_not_found"),
    self: _td("babacom_home|friends|add_self"),
    already: _td("babacom_home|friends|add_already"),
    failed: _td("babacom_home|friends|add_failed"),
} as const;

/**
 * The home screen's main area, laid out like Discord's friends page: tabs for who is online, everyone, requests
 * waiting for an answer and blocked people, and a tab to add a friend by their Matrix ID.
 */
export function FriendsView({ vm }: { vm: FriendsViewModel }): JSX.Element {
    const { tab, people, incomingRequests } = useViewModel(vm);
    const { translate: _t } = useI18n();

    return (
        <section className={styles.page} aria-labelledby="babacom-friends-title">
            <header className={styles.header}>
                <UserProfileIcon width={24} height={24} className={styles.headerIcon} />
                <Text as="h1" size="md" weight="semibold" id="babacom-friends-title" className={styles.title}>
                    {_t("babacom_home|friends|title")}
                </Text>
                <span className={styles.divider} aria-hidden="true" />
                <div role="tablist" aria-label={_t("babacom_home|friends|title")} className={styles.tabs}>
                    {LIST_TABS.map(([key, label]) => (
                        <button
                            key={key}
                            type="button"
                            role="tab"
                            id={`babacom-friends-tab-${key}`}
                            aria-selected={tab === key}
                            aria-controls="babacom-friends-panel"
                            aria-label={
                                key === "pending" && incomingRequests > 0
                                    ? `${_t(label)}, ${_t("babacom_home|sidebar|requests", { count: incomingRequests })}`
                                    : undefined
                            }
                            className={classNames(styles.tab, { [styles.selected]: tab === key })}
                            onClick={() => vm.setTab(key)}
                        >
                            {_t(label)}
                            {key === "pending" && incomingRequests > 0 && (
                                <span className={styles.badge} aria-hidden="true">
                                    {incomingRequests}
                                </span>
                            )}
                        </button>
                    ))}
                    <button
                        type="button"
                        role="tab"
                        id="babacom-friends-tab-add"
                        aria-selected={tab === "add"}
                        aria-controls="babacom-friends-panel"
                        className={classNames(styles.tab, styles.addTab, { [styles.selected]: tab === "add" })}
                        onClick={() => vm.setTab("add")}
                    >
                        {_t("babacom_home|friends|tab_add")}
                    </button>
                </div>
            </header>

            <div
                role="tabpanel"
                id="babacom-friends-panel"
                aria-labelledby={`babacom-friends-tab-${tab}`}
                className={styles.body}
            >
                {tab === "add" ? <AddFriend vm={vm} /> : <PeopleList tab={tab} people={people} vm={vm} />}
            </div>
        </section>
    );
}

interface PeopleListProps {
    tab: Exclude<FriendsTab, "add">;
    people: FriendsPerson[];
    vm: FriendsViewModel;
}

function PeopleList({ tab, people, vm }: PeopleListProps): JSX.Element {
    const { translate: _t } = useI18n();
    if (people.length === 0) {
        return (
            <Text size="md" className={styles.empty}>
                {_t(EMPTY_LABELS[tab])}
            </Text>
        );
    }
    return (
        <>
            <Text as="h2" size="xs" weight="semibold" className={styles.count}>
                {_t(COUNT_LABELS[tab], { count: people.length })}
            </Text>
            <ul className={styles.list}>
                {people.map((person) => (
                    <PersonRow key={person.userId} tab={tab} person={person} vm={vm} />
                ))}
            </ul>
        </>
    );
}

function PersonRow({
    tab,
    person,
    vm,
}: {
    tab: PeopleListProps["tab"];
    person: FriendsPerson;
    vm: FriendsViewModel;
}): JSX.Element {
    const { translate: _t } = useI18n();
    const { userId, name, avatarUrl, presence, request, busy } = person;

    let status: string;
    if (tab === "blocked") status = _t("babacom_home|friends|status_blocked");
    else if (request === "incoming") status = _t("babacom_home|friends|status_incoming");
    else if (request === "outgoing") status = _t("babacom_home|friends|status_outgoing");
    else status = _t(PRESENCE_LABELS[presence]);

    return (
        <li className={styles.person}>
            <PresenceAvatar
                id={userId}
                name={name}
                avatarUrl={avatarUrl}
                presence={tab === "blocked" ? null : presence}
                size="36px"
            />
            <div className={styles.personText}>
                <Text as="span" size="md" weight="semibold" className={styles.ellipsis}>
                    {name}
                    <span className={styles.userId}>{userId}</span>
                </Text>
                <Text as="span" size="sm" className={classNames(styles.ellipsis, styles.status)}>
                    {status}
                </Text>
            </div>
            <div className={styles.actions}>
                {tab === "blocked" && (
                    <Button kind="secondary" size="md" disabled={busy} onClick={() => vm.unblock(userId)}>
                        {_t("babacom_home|friends|unblock")}
                    </Button>
                )}
                {(tab === "online" || tab === "all") && (
                    <RowButton
                        Icon={ChatIcon}
                        label={_t("babacom_home|friends|message", { name })}
                        disabled={busy}
                        onClick={() => vm.message(userId)}
                    />
                )}
                {request === "incoming" && (
                    <>
                        <RowButton
                            Icon={CheckIcon}
                            label={_t("babacom_home|friends|accept", { name })}
                            disabled={busy}
                            onClick={() => vm.accept(userId)}
                        />
                        <RowButton
                            Icon={CloseIcon}
                            label={_t("babacom_home|friends|decline", { name })}
                            disabled={busy}
                            critical
                            onClick={() => vm.decline(userId)}
                        />
                    </>
                )}
                {request === "outgoing" && (
                    <RowButton
                        Icon={CloseIcon}
                        label={_t("babacom_home|friends|cancel", { name })}
                        disabled={busy}
                        critical
                        onClick={() => vm.cancelRequest(userId)}
                    />
                )}
            </div>
        </li>
    );
}

interface RowButtonProps {
    Icon: ComponentType<SVGAttributes<SVGElement>>;
    label: string;
    disabled: boolean;
    critical?: boolean;
    onClick: () => void;
}

function RowButton({ Icon, label, disabled, critical, onClick }: Readonly<RowButtonProps>): JSX.Element {
    return (
        <Tooltip label={label}>
            <IconButton
                size="36px"
                aria-label={label}
                disabled={disabled}
                destructive={critical}
                className={styles.rowButton}
                onClick={onClick}
            >
                <Icon />
            </IconButton>
        </Tooltip>
    );
}

function AddFriend({ vm }: { vm: FriendsViewModel }): JSX.Element {
    const { addFriend } = useViewModel(vm);
    const { translate: _t } = useI18n();
    const { userId, state, sentTo, example } = addFriend;
    const sending = state === "sending";
    const error = state in ADD_FRIEND_ERRORS ? ADD_FRIEND_ERRORS[state as keyof typeof ADD_FRIEND_ERRORS] : null;

    return (
        <Form.Root
            className={styles.addFriend}
            onSubmit={(event) => {
                event.preventDefault();
                vm.sendFriendRequest();
            }}
        >
            <Text as="h2" size="lg" weight="semibold" className={styles.addTitle}>
                {_t("babacom_home|friends|add_title")}
            </Text>
            <Text size="sm" className={styles.status}>
                {_t("babacom_home|friends|add_description", { example })}
            </Text>
            <Form.Field name="friendId" serverInvalid={error !== null}>
                <Form.Label>{_t("babacom_home|friends|add_label")}</Form.Label>
                <div className={styles.addRow}>
                    <Form.TextControl
                        className={styles.addInput}
                        value={userId}
                        onChange={(event) => vm.setAddFriendId(event.target.value)}
                        // Read-only rather than disabled while sending, as in the create-channel form
                        readOnly={sending}
                        aria-busy={sending}
                        placeholder={example}
                        autoComplete="off"
                        spellCheck={false}
                    />
                    <Button kind="primary" size="md" type="submit" disabled={sending || userId.trim() === ""}>
                        {sending ? _t("babacom_home|friends|add_sending") : _t("babacom_home|friends|add_send")}
                    </Button>
                </div>
                {error && <Form.ErrorMessage>{_t(error)}</Form.ErrorMessage>}
                {state === "sent" && sentTo && (
                    <Form.SuccessMessage>{_t("babacom_home|friends|add_sent", { userId: sentTo })}</Form.SuccessMessage>
                )}
            </Form.Field>
        </Form.Root>
    );
}
