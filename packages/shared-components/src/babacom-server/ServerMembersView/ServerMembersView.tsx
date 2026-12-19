/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React, { type JSX, useState } from "react";
import { Alert, Avatar, Form, Menu, MenuItem, Text } from "@vector-im/compound-web";
import { CloseIcon, PlusIcon } from "@vector-im/compound-design-tokens/assets/web/icons";

import { type ViewModel, useViewModel } from "../../core/viewmodel";
import { useI18n } from "../../core/i18n/i18nContext";
import styles from "./ServerMembersView.module.css";

/** A role a member holds or could be given. */
export interface ServerMemberRole {
    id: string;
    name: string;
    /** Name colour as "#rrggbb", or null for the default. */
    color: string | null;
}

/** A role a member holds, with whether the person may take it away. */
export interface ServerMemberRoleChip extends ServerMemberRole {
    removable: boolean;
}

/** One member of the server. */
export interface ServerMemberRow {
    userId: string;
    name: string;
    avatarUrl?: string;
    /** Whether the member owns the server. */
    owner: boolean;
    /** Roles they hold, highest first. */
    roles: ServerMemberRoleChip[];
    /** Roles the person may give them. */
    assignable: ServerMemberRole[];
}

/** Why the last change failed. */
export type ServerMembersError = "failed" | "notAllowed";

/** Display state of a server's members page. */
export interface ServerMembersViewSnapshot {
    /** Members matching the search, owner first, then by name. */
    members: ServerMemberRow[];
    query: string;
    /** Whether a change is being saved, which disables the controls. */
    busy: boolean;
    error: ServerMembersError | null;
}

interface ServerMembersViewActions {
    setQuery: (query: string) => void;
    addRole: (userId: string, roleId: string) => void;
    removeRole: (userId: string, roleId: string) => void;
}

/** The members page's data and actions. */
export type ServerMembersViewModel = ViewModel<ServerMembersViewSnapshot> & ServerMembersViewActions;

/** A role's colour dot, or an outline for the default colour. */
function Dot({ color }: { color: string | null }): JSX.Element {
    return (
        <span
            className={color ? styles.dot : `${styles.dot} ${styles.dotDefault}`}
            style={color ? { backgroundColor: color } : undefined}
            aria-hidden
        />
    );
}

/** The button that opens the list of roles to give a member. */
function AddRole({
    member,
    disabled,
    onAdd,
}: {
    member: ServerMemberRow;
    disabled: boolean;
    onAdd: (roleId: string) => void;
}): JSX.Element {
    const [open, setOpen] = useState(false);
    const { translate: _t } = useI18n();
    const label = _t("babacom_server|members|add_role", { name: member.name });
    return (
        <Menu
            open={open}
            onOpenChange={setOpen}
            title={label}
            showTitle={false}
            align="start"
            side="bottom"
            trigger={
                <button type="button" className={styles.add} aria-label={label} disabled={disabled}>
                    <PlusIcon width={16} height={16} aria-hidden />
                </button>
            }
        >
            {member.assignable.map((role) => (
                <MenuItem
                    key={role.id}
                    label={role.name}
                    Icon={() => <Dot color={role.color} />}
                    onSelect={() => onAdd(role.id)}
                />
            ))}
        </Menu>
    );
}

/**
 * A BabaCom server's members with the roles each holds, where people who manage roles give and take them, as on
 * Discord. Every member shows their Matrix ID beside their name.
 */
export function ServerMembersView({ vm }: { vm: ServerMembersViewModel }): JSX.Element {
    const { members, query, busy, error } = useViewModel(vm);
    const { translate: _t } = useI18n();

    return (
        <div className={styles.page}>
            <Form.Root onSubmit={(event) => event.preventDefault()}>
                <Form.Field name="memberSearch">
                    <Form.Label>{_t("babacom_server|members|search_label")}</Form.Label>
                    <Form.TextControl
                        type="search"
                        value={query}
                        onChange={(event) => vm.setQuery(event.target.value)}
                        placeholder={_t("babacom_server|members|search_placeholder")}
                    />
                </Form.Field>
            </Form.Root>

            {error && (
                <Alert type="critical" title={_t("babacom_server|members|error_title")}>
                    {error === "notAllowed"
                        ? _t("babacom_server|members|error_not_allowed")
                        : _t("babacom_server|members|error_failed")}
                </Alert>
            )}

            {members.length === 0 ? (
                <Text size="sm" className={styles.empty}>
                    {_t("babacom_server|members|empty")}
                </Text>
            ) : (
                <ul className={styles.list} aria-label={_t("babacom_server|members|list_label")}>
                    {members.map((member) => (
                        <li key={member.userId} className={styles.member}>
                            <Avatar
                                id={member.userId}
                                name={member.name}
                                src={member.avatarUrl}
                                type="round"
                                size="36px"
                            />
                            <div className={styles.identity}>
                                <Text as="span" size="md" weight="semibold" className={styles.name}>
                                    {member.name}
                                    {member.owner && (
                                        <span className={styles.owner}>{_t("babacom_server|members|owner")}</span>
                                    )}
                                </Text>
                                <Text as="span" size="sm" className={styles.userId}>
                                    {member.userId}
                                </Text>
                            </div>
                            <ul
                                className={styles.roles}
                                aria-label={_t("babacom_server|members|roles_of", { name: member.name })}
                            >
                                {member.roles.map((role) => (
                                    <li key={role.id} className={styles.chip}>
                                        <Dot color={role.color} />
                                        <span>{role.name}</span>
                                        {role.removable && (
                                            <button
                                                type="button"
                                                className={styles.remove}
                                                aria-label={_t("babacom_server|members|remove_role", {
                                                    role: role.name,
                                                    name: member.name,
                                                })}
                                                disabled={busy}
                                                onClick={() => vm.removeRole(member.userId, role.id)}
                                            >
                                                <CloseIcon width={16} height={16} aria-hidden />
                                            </button>
                                        )}
                                    </li>
                                ))}
                                {member.assignable.length > 0 && (
                                    <li>
                                        <AddRole
                                            member={member}
                                            disabled={busy}
                                            onAdd={(roleId) => vm.addRole(member.userId, roleId)}
                                        />
                                    </li>
                                )}
                            </ul>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
