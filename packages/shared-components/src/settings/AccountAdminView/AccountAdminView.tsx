/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React, { type JSX, type FormEvent, useId } from "react";
import {
    Alert,
    Button,
    Dropdown,
    Field,
    H3,
    InlineSpinner,
    Label,
    Root,
    Text,
    TextControl,
    ErrorMessage,
} from "@vector-im/compound-web";
import CopyIcon from "@vector-im/compound-design-tokens/assets/web/icons/copy";

import { type ViewModel, useViewModel } from "../../core/viewmodel";
import { useI18n } from "../../core/i18n/i18nContext";
import styles from "./AccountAdminView.module.css";

/** Why loading or an action failed. Matches the kinds of error the admin service reports. */
export type AccountAdminViewErrorReason = "unreachable" | "notAdmin" | "notFound" | "rejected";

/** How long a new invite code stays valid, in days, or `never`. */
export type AccountAdminInviteExpiry = "never" | "1" | "7" | "30";

/** One invite code as the page lists it. */
export interface AccountAdminInviteItem {
    code: string;
    /** Sign-ups the code allows in total, or `null` for no limit. */
    usesAllowed: number | null;
    /** Sign-ups that finished with the code. */
    completed: number;
    /** Sign-ups the code still allows, or `null` for no limit. */
    usesLeft: number | null;
    /** When the code stops working, already formatted for display, or `null` if it never expires. */
    expiresText: string | null;
    /** Whether the expiry date has passed. */
    expired: boolean;
}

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
export type AccountAdminNotice =
    | "inviteCreated"
    | "inviteCopied"
    | "inviteRevoked"
    | "passwordCopied"
    | "copyFailed"
    | "userDeactivated";

/** Display state of the admin page. */
export interface AccountAdminViewSnapshot {
    /** Whether the lists are being fetched. */
    loading: boolean;
    /** Why the last load or action failed, with the server's own reason for `rejected`. */
    error: { reason: AccountAdminViewErrorReason; detail?: string } | null;
    invites: AccountAdminInviteItem[];
    /** The text in the "uses" field of the new invite form. */
    newInviteUses: string;
    /** Whether {@link newInviteUses} is not a whole number from 1 to 100. */
    newInviteUsesInvalid: boolean;
    newInviteExpiry: AccountAdminInviteExpiry;
    creatingInvite: boolean;
    users: AccountAdminUserItem[];
    /** The invite code or user ID an action is running on, which disables that row's buttons. */
    busyId: string | null;
    /** A password that was just reset. Shown once, until dismissed. */
    temporaryPassword: { userId: string; userName: string; password: string } | null;
    /** The account waiting for the admin to confirm deactivation. */
    confirmDeactivate: { userId: string; userName: string } | null;
    notice: AccountAdminNotice | null;
}

interface AccountAdminViewActions {
    /** Load the invite codes and accounts again. */
    refresh: () => void;
    setNewInviteUses: (uses: string) => void;
    setNewInviteExpiry: (expiry: AccountAdminInviteExpiry) => void;
    createInvite: () => void;
    copyInvite: (code: string) => void;
    revokeInvite: (code: string) => void;
    resetPassword: (userId: string) => void;
    copyTemporaryPassword: () => void;
    dismissTemporaryPassword: () => void;
    askDeactivate: (userId: string) => void;
    cancelDeactivate: () => void;
    confirmDeactivate: () => void;
}

/** The admin page's data and actions. */
export type AccountAdminViewModel = ViewModel<AccountAdminViewSnapshot> & AccountAdminViewActions;

const EXPIRY_VALUES: AccountAdminInviteExpiry[] = ["never", "1", "7", "30"];

/**
 * The BabaCom admin page: invite codes and member accounts.
 *
 * Only shown to a server admin. Every destructive action is either undoable (revoking a code only stops new sign-ups)
 * or asks first (deactivating an account).
 */
export function AccountAdminView({ vm }: { vm: AccountAdminViewModel }): JSX.Element {
    const state = useViewModel(vm);
    const { translate: _t } = useI18n();
    const invitesHeadingId = useId();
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
            case "inviteCreated":
                return _t("account_admin|notice_invite_created");
            case "inviteCopied":
                return _t("account_admin|notice_invite_copied");
            case "inviteRevoked":
                return _t("account_admin|notice_invite_revoked");
            case "passwordCopied":
                return _t("account_admin|notice_password_copied");
            case "copyFailed":
                return _t("account_admin|notice_copy_failed");
            case "userDeactivated":
                return _t("account_admin|notice_user_deactivated");
        }
    };

    const expiryLabel = (expiry: AccountAdminInviteExpiry | null): string => {
        switch (expiry) {
            case "1":
                return _t("account_admin|expiry_1_day");
            case "7":
                return _t("account_admin|expiry_7_days");
            case "30":
                return _t("account_admin|expiry_30_days");
            default:
                return _t("account_admin|expiry_never");
        }
    };

    const onCreate = (event: FormEvent): void => {
        event.preventDefault();
        vm.createInvite();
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

            <section className={styles.section} aria-labelledby={invitesHeadingId}>
                <H3 id={invitesHeadingId} className={styles.heading}>
                    {_t("account_admin|invites_heading")}
                </H3>
                <Text as="p" size="sm" className={styles.hint}>
                    {_t("account_admin|invites_description")}
                </Text>

                <Root onSubmit={onCreate}>
                    <div className={styles.form}>
                        <Field name="uses" className={styles.usesField}>
                            <Label>{_t("account_admin|uses_label")}</Label>
                            <TextControl
                                type="number"
                                inputMode="numeric"
                                min={1}
                                max={100}
                                value={state.newInviteUses}
                                onChange={(e) => vm.setNewInviteUses(e.currentTarget.value)}
                                aria-invalid={state.newInviteUsesInvalid}
                            />
                            {state.newInviteUsesInvalid && (
                                <ErrorMessage>{_t("account_admin|uses_invalid")}</ErrorMessage>
                            )}
                        </Field>
                        <Dropdown
                            className={styles.expiry}
                            label={_t("account_admin|expiry_label")}
                            values={EXPIRY_VALUES}
                            value={state.newInviteExpiry}
                            onValueChange={(value) => vm.setNewInviteExpiry(value)}
                            renderItem={(value) => expiryLabel(value)}
                        />
                        <Button
                            type="submit"
                            kind="primary"
                            size="md"
                            className={styles.create}
                            disabled={state.creatingInvite || state.newInviteUsesInvalid}
                        >
                            {_t("account_admin|create_invite")}
                        </Button>
                    </div>
                </Root>

                {state.loading && <InlineSpinner aria-label={_t("account_admin|loading")} />}
                {!state.loading && state.invites.length === 0 && (
                    <Text as="p" size="sm" className={styles.hint}>
                        {_t("account_admin|no_invites")}
                    </Text>
                )}
                {state.invites.length > 0 && (
                    <ul className={styles.list} aria-labelledby={invitesHeadingId}>
                        {state.invites.map((invite) => (
                            <InviteRow key={invite.code} invite={invite} vm={vm} busy={state.busyId === invite.code} />
                        ))}
                    </ul>
                )}
            </section>

            <section className={styles.section} aria-labelledby={usersHeadingId}>
                <H3 id={usersHeadingId} className={styles.heading}>
                    {_t("account_admin|users_heading")}
                </H3>
                <Text as="p" size="sm" className={styles.hint}>
                    {_t("account_admin|users_description")}
                </Text>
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

function InviteRow({
    invite,
    vm,
    busy,
}: {
    invite: AccountAdminInviteItem;
    vm: AccountAdminViewModel;
    busy: boolean;
}): JSX.Element {
    const { translate: _t } = useI18n();
    const usedUp = invite.usesLeft === 0;
    const status = invite.expired
        ? _t("account_admin|invite_expired")
        : usedUp
          ? _t("account_admin|invite_used_up")
          : _t("account_admin|invite_usable");
    const uses =
        invite.usesAllowed === null
            ? _t("account_admin|uses_unlimited", { completed: invite.completed })
            : _t("account_admin|uses_count", { completed: invite.completed, allowed: invite.usesAllowed });
    const expiry = invite.expiresText
        ? _t("account_admin|expires_at", { date: invite.expiresText })
        : _t("account_admin|expiry_never");

    return (
        <li className={styles.row} aria-label={invite.code}>
            <div className={styles.details}>
                <code className={styles.code}>{invite.code}</code>
                <Text as="span" size="sm" className={styles.hint}>
                    {status} · {uses} · {expiry}
                </Text>
            </div>
            <div className={styles.actions}>
                <Button kind="secondary" size="md" Icon={CopyIcon} onClick={() => vm.copyInvite(invite.code)}>
                    {_t("account_admin|copy_invite")}
                </Button>
                <Button
                    kind="secondary"
                    destructive
                    size="md"
                    onClick={() => vm.revokeInvite(invite.code)}
                    disabled={busy}
                >
                    {_t("account_admin|revoke_invite")}
                </Button>
            </div>
        </li>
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
