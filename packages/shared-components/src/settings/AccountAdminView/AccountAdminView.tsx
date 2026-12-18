/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React, { type JSX, useId } from "react";
import { Alert, Button, H3, InlineSpinner, Text } from "@vector-im/compound-web";
import CopyIcon from "@vector-im/compound-design-tokens/assets/web/icons/copy";

import { type ViewModel, useViewModel } from "../../core/viewmodel";
import { useI18n } from "../../core/i18n/i18nContext";
import styles from "./AccountAdminView.module.css";

/** Why loading or an action failed. Matches the kinds of error the admin service reports. */
export type AccountAdminViewErrorReason = "unreachable" | "notAdmin" | "notFound" | "rejected";

/** One member account as the page lists it. */
export interface AccountAdminUserItem {
    /** The full user ID, always shown next to the name. */
    id: string;
    displayName: string | null;
    isAdmin: boolean;
    deactivated: boolean;
    /** Whether this is the signed-in admin, who cannot reset or deactivate themselves here. */
    isSelf: boolean;
}

/** Short confirmations shown after an action succeeds. */
export type AccountAdminNotice = "passwordCopied" | "copyFailed" | "userDeactivated";

/** Display state of the admin page. */
export interface AccountAdminViewSnapshot {
    /** Whether the lists are being fetched. */
    loading: boolean;
    /** Why the last load or action failed, with the server's own reason for `rejected`. */
    error: { reason: AccountAdminViewErrorReason; detail?: string } | null;
    users: AccountAdminUserItem[];
    /** The user ID an action is running on, which disables that row's buttons. */
    busyId: string | null;
    /** A password that was just reset. Shown once, until dismissed. */
    temporaryPassword: { userId: string; userName: string; password: string } | null;
    /** The account waiting for the admin to confirm deactivation. */
    confirmDeactivate: { userId: string; userName: string } | null;
    notice: AccountAdminNotice | null;
}

interface AccountAdminViewActions {
    /** Load the accounts again. */
    refresh: () => void;
    resetPassword: (userId: string) => void;
    copyTemporaryPassword: () => void;
    dismissTemporaryPassword: () => void;
    askDeactivate: (userId: string) => void;
    cancelDeactivate: () => void;
    confirmDeactivate: () => void;
}

/** The admin page's data and actions. */
export type AccountAdminViewModel = ViewModel<AccountAdminViewSnapshot> & AccountAdminViewActions;

/**
 * The BabaCom admin page: member accounts.
 *
 * Only shown to a server admin. Every destructive action is either undoable (revoking a code only stops new sign-ups)
 * or asks first (deactivating an account).
 */
export function AccountAdminView({ vm }: { vm: AccountAdminViewModel }): JSX.Element {
    const state = useViewModel(vm);
    const { translate: _t } = useI18n();
    const usersHeadingId = useId();

    const errorText = (error: NonNullable<AccountAdminViewSnapshot["error"]>): string => {
        switch (error.reason) {
            case "unreachable":
                return _t("account_admin|error_unreachable");
            case "notAdmin":
                return _t("account_admin|error_not_admin");
            case "notFound":
                return _t("account_admin|error_not_found");
            case "rejected":
                return error.detail
                    ? _t("account_admin|error_rejected_detail", { detail: error.detail })
                    : _t("account_admin|error_rejected");
        }
    };

    const noticeText = (notice: AccountAdminNotice): string => {
        switch (notice) {
            case "passwordCopied":
                return _t("account_admin|notice_password_copied");
            case "copyFailed":
                return _t("account_admin|notice_copy_failed");
            case "userDeactivated":
                return _t("account_admin|notice_user_deactivated");
        }
    };

    return (
        <div className={styles.page}>
            {state.error && (
                <Alert
                    type="critical"
                    title={_t("account_admin|error_title")}
                    actions={
                        <Button kind="secondary" size="md" onClick={() => vm.refresh()}>
                            {_t("account_admin|retry")}
                        </Button>
                    }
                >
                    {errorText(state.error)}
                </Alert>
            )}

            {state.temporaryPassword && (
                <Alert
                    type="success"
                    title={_t("account_admin|password_title", { name: state.temporaryPassword.userName })}
                    onClose={() => vm.dismissTemporaryPassword()}
                    actions={
                        <Button kind="secondary" size="md" Icon={CopyIcon} onClick={() => vm.copyTemporaryPassword()}>
                            {_t("account_admin|copy_password")}
                        </Button>
                    }
                >
                    <code className={styles.secret} aria-label={_t("account_admin|password_label")}>
                        {state.temporaryPassword.password}
                    </code>
                    <Text as="span" size="sm" className={styles.hint}>
                        {_t("account_admin|password_hint")}
                    </Text>
                </Alert>
            )}

            {state.confirmDeactivate && (
                <Alert
                    type="critical"
                    title={_t("account_admin|deactivate_title", { name: state.confirmDeactivate.userName })}
                    actions={
                        <>
                            <Button
                                kind="primary"
                                destructive
                                size="md"
                                onClick={() => vm.confirmDeactivate()}
                                disabled={state.busyId === state.confirmDeactivate.userId}
                            >
                                {_t("account_admin|deactivate_confirm")}
                            </Button>
                            <Button kind="tertiary" size="md" onClick={() => vm.cancelDeactivate()}>
                                {_t("action|cancel")}
                            </Button>
                        </>
                    }
                >
                    {_t("account_admin|deactivate_warning", { userId: state.confirmDeactivate.userId })}
                </Alert>
            )}

            <Text as="p" size="sm" role="status" className={styles.notice}>
                {state.notice ? noticeText(state.notice) : ""}
            </Text>

            <section className={styles.section} aria-labelledby={usersHeadingId}>
                <H3 id={usersHeadingId} className={styles.heading}>
                    {_t("account_admin|users_heading")}
                </H3>
                <Text as="p" size="sm" className={styles.hint}>
                    {_t("account_admin|users_description")}
                </Text>
                {state.loading && <InlineSpinner aria-label={_t("account_admin|loading")} />}
                {state.users.length > 0 && (
                    <ul className={styles.list} aria-labelledby={usersHeadingId}>
                        {state.users.map((user) => (
                            <UserRow key={user.id} user={user} vm={vm} busy={state.busyId === user.id} />
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
}

function UserRow({
    user,
    vm,
    busy,
}: {
    user: AccountAdminUserItem;
    vm: AccountAdminViewModel;
    busy: boolean;
}): JSX.Element {
    const { translate: _t } = useI18n();
    const tags = [
        user.isSelf && _t("account_admin|user_self"),
        user.isAdmin && _t("account_admin|user_admin"),
        user.deactivated && _t("account_admin|user_deactivated"),
    ].filter(Boolean);
    const canManage = !user.isSelf && !user.deactivated;

    return (
        <li className={styles.row} aria-label={user.id}>
            <div className={styles.details}>
                <Text as="span" size="md" weight="semibold" className={styles.name}>
                    {user.displayName ?? user.id}
                </Text>
                <Text as="span" size="sm" className={styles.hint}>
                    {[user.id, ...tags].join(" · ")}
                </Text>
            </div>
            {canManage && (
                <div className={styles.actions}>
                    <Button kind="secondary" size="md" onClick={() => vm.resetPassword(user.id)} disabled={busy}>
                        {_t("account_admin|reset_password")}
                    </Button>
                    <Button
                        kind="secondary"
                        destructive
                        size="md"
                        onClick={() => vm.askDeactivate(user.id)}
                        disabled={busy}
                    >
                        {_t("account_admin|deactivate")}
                    </Button>
                </div>
            )}
        </li>
    );
}
