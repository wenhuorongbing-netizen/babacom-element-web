/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React, { type JSX } from "react";
import { Alert, Button, Form, Heading, SettingsToggleInput, Text } from "@vector-im/compound-web";
import {
    CheckIcon,
    ChevronDownIcon,
    ChevronUpIcon,
    DeleteIcon,
    LockIcon,
    PlusIcon,
} from "@vector-im/compound-design-tokens/assets/web/icons";
import classNames from "classnames";

import { type ViewModel, useViewModel } from "../../core/viewmodel";
import { useI18n } from "../../core/i18n/i18nContext";
import { _td } from "../../core/i18n/i18n";
import styles from "./ServerRolesView.module.css";

/** A permission a role can grant, in the order the editor lists them. */
export type ServerPermissionId =
    | "administrator"
    | "manage_server"
    | "manage_channels"
    | "manage_roles"
    | "kick"
    | "ban"
    | "invite"
    | "manage_messages"
    | "mention_everyone"
    | "send_messages"
    | "connect_voice"
    | "take_over_share";

/** Id of the built-in role every member has. */
export const EVERYONE_ROLE_ID = "everyone";

/** Colours offered for a role's name, as on Discord. */
export const ROLE_COLORS = [
    "#1abc9c",
    "#2ecc71",
    "#3498db",
    "#9b59b6",
    "#e91e63",
    "#f1c40f",
    "#e67e22",
    "#e74c3c",
    "#95a5a6",
    "#607d8b",
];

/** A role in the list on the left. */
export interface ServerRoleRow {
    /** The role's id, or {@link EVERYONE_ROLE_ID}. */
    id: string;
    name: string;
    /** Name colour as "#rrggbb", or null for the default. */
    color: string | null;
    memberCount: number;
}

/** One permission switch in the editor. */
export interface ServerRolePermissionRow {
    id: ServerPermissionId;
    /** Whether the role grants it itself, gets it from a lower role or from administrator, or lacks it. */
    state: "own" | "inherited" | "off";
    /** Whether the person may flip it; false for inherited permissions and ones above their own level. */
    editable: boolean;
}

/** The role open in the editor. */
export interface ServerRoleEditor {
    id: string;
    /** The name as typed, saved when the field loses focus. */
    name: string;
    color: string | null;
    hoist: boolean;
    /** Whether the person may change the role at all: it is below their own highest role. */
    editable: boolean;
    permissions: ServerRolePermissionRow[];
    canMoveUp: boolean;
    canMoveDown: boolean;
    canDelete: boolean;
    /** Whether the delete button is waiting for a second click to confirm. */
    confirmingDelete: boolean;
}

/** Why the last change failed. */
export type ServerRolesError = "failed" | "notAllowed" | "nameRequired";

/** Display state of a server's roles page. */
export interface ServerRolesViewSnapshot {
    /** Roles from the highest down, with @everyone last. */
    roles: ServerRoleRow[];
    selectedId: string;
    editor: ServerRoleEditor;
    /** Whether the person may add a role. */
    canCreate: boolean;
    /** Whether a change is being saved, which disables the controls. */
    busy: boolean;
    error: ServerRolesError | null;
}

interface ServerRolesViewActions {
    select: (roleId: string) => void;
    createRole: () => void;
    setName: (name: string) => void;
    saveName: () => void;
    setColor: (color: string | null) => void;
    setHoist: (hoist: boolean) => void;
    setPermission: (permission: ServerPermissionId, on: boolean) => void;
    moveUp: () => void;
    moveDown: () => void;
    /** First click asks to confirm, the second deletes. */
    deleteRole: () => void;
    cancelDelete: () => void;
}

/** The roles page's data and actions. */
export type ServerRolesViewModel = ViewModel<ServerRolesViewSnapshot> & ServerRolesViewActions;

const PERMISSION_LABELS: Record<ServerPermissionId, { label: string; help: string }> = {
    administrator: {
        label: _td("babacom_server|roles|permission_administrator"),
        help: _td("babacom_server|roles|permission_administrator_help"),
    },
    manage_server: {
        label: _td("babacom_server|roles|permission_manage_server"),
        help: _td("babacom_server|roles|permission_manage_server_help"),
    },
    manage_channels: {
        label: _td("babacom_server|roles|permission_manage_channels"),
        help: _td("babacom_server|roles|permission_manage_channels_help"),
    },
    manage_roles: {
        label: _td("babacom_server|roles|permission_manage_roles"),
        help: _td("babacom_server|roles|permission_manage_roles_help"),
    },
    kick: {
        label: _td("babacom_server|roles|permission_kick"),
        help: _td("babacom_server|roles|permission_kick_help"),
    },
    ban: {
        label: _td("babacom_server|roles|permission_ban"),
        help: _td("babacom_server|roles|permission_ban_help"),
    },
    invite: {
        label: _td("babacom_server|roles|permission_invite"),
        help: _td("babacom_server|roles|permission_invite_help"),
    },
    manage_messages: {
        label: _td("babacom_server|roles|permission_manage_messages"),
        help: _td("babacom_server|roles|permission_manage_messages_help"),
    },
    mention_everyone: {
        label: _td("babacom_server|roles|permission_mention_everyone"),
        help: _td("babacom_server|roles|permission_mention_everyone_help"),
    },
    send_messages: {
        label: _td("babacom_server|roles|permission_send_messages"),
        help: _td("babacom_server|roles|permission_send_messages_help"),
    },
    connect_voice: {
        label: _td("babacom_server|roles|permission_connect_voice"),
        help: _td("babacom_server|roles|permission_connect_voice_help"),
    },
    take_over_share: {
        label: _td("babacom_server|roles|permission_take_over_share"),
        help: _td("babacom_server|roles|permission_take_over_share_help"),
    },
};

const ERRORS: Record<ServerRolesError, string> = {
    failed: _td("babacom_server|roles|error_failed"),
    notAllowed: _td("babacom_server|roles|error_not_allowed"),
    nameRequired: _td("babacom_server|roles|error_name_required"),
};

/** A role's colour dot, or an outline for the default colour. */
function RoleDot({ color }: { color: string | null }): JSX.Element {
    return (
        <span
            className={classNames(styles.dot, { [styles.dotDefault]: !color })}
            style={color ? { backgroundColor: color } : undefined}
            aria-hidden
        />
    );
}

/**
 * A BabaCom server's roles, as on Discord: the list of roles on the left, from the highest down to @everyone, and
 * the selected role's name, colour, permissions and position on the right.
 */
export function ServerRolesView({ vm }: { vm: ServerRolesViewModel }): JSX.Element {
    const { roles, selectedId, editor, canCreate, busy, error } = useViewModel(vm);
    const { translate: _t } = useI18n();
    const isEveryone = editor.id === EVERYONE_ROLE_ID;

    return (
        <div className={styles.page}>
            <nav className={styles.list} aria-label={_t("babacom_server|roles|list_label")}>
                <Button
                    kind="secondary"
                    size="md"
                    Icon={PlusIcon}
                    onClick={() => vm.createRole()}
                    disabled={!canCreate || busy}
                >
                    {_t("babacom_server|roles|create")}
                </Button>
                <ul className={styles.rows}>
                    {roles.map((role) => (
                        <li key={role.id}>
                            <button
                                type="button"
                                className={classNames(styles.row, { [styles.selected]: role.id === selectedId })}
                                aria-current={role.id === selectedId ? "true" : undefined}
                                onClick={() => vm.select(role.id)}
                            >
                                <RoleDot color={role.color} />
                                <span className={styles.rowName}>
                                    {role.id === EVERYONE_ROLE_ID ? _t("babacom_server|roles|everyone") : role.name}
                                </span>
                                <span className={styles.count}>
                                    {_t("babacom_server|roles|member_count", { count: role.memberCount })}
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>
            </nav>

            <section className={styles.editor} aria-labelledby="babacom-role-editor-title">
                <Heading as="h2" size="md" weight="semibold" id="babacom-role-editor-title">
                    {isEveryone
                        ? _t("babacom_server|roles|everyone_title")
                        : _t("babacom_server|roles|edit_title", { name: editor.name })}
                </Heading>
                {isEveryone && (
                    <Text size="md" className={styles.hint}>
                        {_t("babacom_server|roles|everyone_description")}
                    </Text>
                )}
                {!editor.editable && (
                    <Text size="md" className={styles.locked}>
                        <LockIcon width={16} height={16} aria-hidden />
                        {_t("babacom_server|roles|locked")}
                    </Text>
                )}
                {error && (
                    <Alert type="critical" title={_t("babacom_server|roles|error_title")}>
                        {_t(ERRORS[error])}
                    </Alert>
                )}

                <Form.Root onSubmit={(event) => event.preventDefault()} className={styles.form}>
                    {!isEveryone && (
                        <>
                            <Form.Field name="roleName" serverInvalid={error === "nameRequired"}>
                                <Form.Label>{_t("babacom_server|roles|name_label")}</Form.Label>
                                <Form.TextControl
                                    value={editor.name}
                                    onChange={(event) => vm.setName(event.target.value)}
                                    onBlur={() => vm.saveName()}
                                    onKeyDown={(event) => {
                                        if (event.key === "Enter") vm.saveName();
                                    }}
                                    readOnly={!editor.editable || busy}
                                    maxLength={100}
                                />
                            </Form.Field>

                            <fieldset className={styles.colors} disabled={!editor.editable || busy}>
                                <legend className={styles.legend}>{_t("babacom_server|roles|color_label")}</legend>
                                {[null, ...ROLE_COLORS].map((color) => {
                                    const selected = editor.color === color;
                                    return (
                                        <button
                                            key={color ?? "default"}
                                            type="button"
                                            className={classNames(styles.swatch, { [styles.dotDefault]: !color })}
                                            style={color ? { backgroundColor: color } : undefined}
                                            aria-label={color ?? _t("babacom_server|roles|color_default")}
                                            aria-pressed={selected}
                                            onClick={() => vm.setColor(color)}
                                        >
                                            {selected && <CheckIcon width={20} height={20} aria-hidden />}
                                        </button>
                                    );
                                })}
                            </fieldset>

                            <SettingsToggleInput
                                name="roleHoist"
                                label={_t("babacom_server|roles|hoist_label")}
                                helpMessage={_t("babacom_server|roles|hoist_help")}
                                checked={editor.hoist}
                                // aria-disabled instead of disabled: Compound greys a disabled switch's help text below 4.5:1
                                aria-disabled={!editor.editable || busy}
                                onChange={(event) => {
                                    if (editor.editable && !busy) vm.setHoist(event.target.checked);
                                }}
                            />
                        </>
                    )}

                    <Heading as="h3" size="md" weight="semibold">
                        {_t("babacom_server|roles|permissions_title")}
                    </Heading>
                    {editor.permissions.map((permission) => (
                        <SettingsToggleInput
                            key={permission.id}
                            name={`permission-${permission.id}`}
                            label={_t(PERMISSION_LABELS[permission.id].label)}
                            helpMessage={
                                permission.state === "inherited"
                                    ? _t("babacom_server|roles|inherited")
                                    : _t(PERMISSION_LABELS[permission.id].help)
                            }
                            checked={permission.state !== "off"}
                            aria-disabled={!permission.editable || busy}
                            onChange={(event) => {
                                if (permission.editable && !busy) vm.setPermission(permission.id, event.target.checked);
                            }}
                        />
                    ))}
                </Form.Root>

                {!isEveryone && (
                    <div className={styles.actions}>
                        <Button
                            kind="secondary"
                            size="md"
                            Icon={ChevronUpIcon}
                            onClick={() => vm.moveUp()}
                            disabled={!editor.canMoveUp || busy}
                        >
                            {_t("babacom_server|roles|move_up")}
                        </Button>
                        <Button
                            kind="secondary"
                            size="md"
                            Icon={ChevronDownIcon}
                            onClick={() => vm.moveDown()}
                            disabled={!editor.canMoveDown || busy}
                        >
                            {_t("babacom_server|roles|move_down")}
                        </Button>
                        <Button
                            kind="secondary"
                            destructive
                            size="md"
                            Icon={DeleteIcon}
                            onClick={() => vm.deleteRole()}
                            disabled={!editor.canDelete || busy}
                        >
                            {editor.confirmingDelete
                                ? _t("babacom_server|roles|delete_confirm")
                                : _t("babacom_server|roles|delete")}
                        </Button>
                        {editor.confirmingDelete && (
                            <Button kind="tertiary" size="md" onClick={() => vm.cancelDelete()} disabled={busy}>
                                {_t("action|cancel")}
                            </Button>
                        )}
                    </div>
                )}
            </section>
        </div>
    );
}
