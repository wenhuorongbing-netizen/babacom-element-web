/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React, { type JSX, useId, useRef } from "react";
import { Alert, Button, Form, Text } from "@vector-im/compound-web";
import ImageIcon from "@vector-im/compound-design-tokens/assets/web/icons/image";

import { type ViewModel, useViewModel } from "../../core/viewmodel";
import { useI18n } from "../../core/i18n/i18nContext";
import styles from "./CreateServerView.module.css";

/** Why the server could not be created. */
export type CreateServerError = "nameRequired" | "failed";

/** Display state of the create-server form. */
export interface CreateServerViewSnapshot {
    /** The server name as typed. */
    name: string;
    /** A local preview URL of the chosen icon, or null when there is none. */
    iconUrl: string | null;
    /** Whether the server is being created, which disables the form. */
    busy: boolean;
    error: CreateServerError | null;
}

interface CreateServerViewActions {
    setName: (name: string) => void;
    /** Choose an icon, or remove it with null. */
    setIcon: (file: File | null) => void;
    /** Create the server. */
    submit: () => void;
    cancel: () => void;
}

/** The create-server form's data and actions. */
export type CreateServerViewModel = ViewModel<CreateServerViewSnapshot> & CreateServerViewActions;

/**
 * The form that creates a BabaCom server: an optional icon and a name. The server starts with a text and a voice
 * channel, which the form says, so the person knows what they get.
 */
export function CreateServerView({ vm }: { vm: CreateServerViewModel }): JSX.Element {
    const { name, iconUrl, busy, error } = useViewModel(vm);
    const { translate: _t } = useI18n();
    const fileInput = useRef<HTMLInputElement>(null);
    const hintId = useId();
    const initial = name.trim().charAt(0).toUpperCase();

    return (
        <Form.Root
            className={styles.form}
            onSubmit={(event) => {
                event.preventDefault();
                vm.submit();
            }}
        >
            <Text as="p" size="md" className={styles.intro}>
                {_t("babacom_server|create|intro")}
            </Text>

            <div className={styles.iconRow}>
                <button
                    type="button"
                    className={styles.iconButton}
                    onClick={() => fileInput.current?.click()}
                    disabled={busy}
                    aria-label={
                        iconUrl ? _t("babacom_server|create|change_icon") : _t("babacom_server|create|add_icon")
                    }
                >
                    {iconUrl ? (
                        <img className={styles.iconImage} src={iconUrl} alt="" />
                    ) : initial ? (
                        <span className={styles.iconInitial} aria-hidden="true">
                            {initial}
                        </span>
                    ) : (
                        <ImageIcon width={24} height={24} aria-hidden="true" />
                    )}
                </button>
                <div className={styles.iconText}>
                    <Text as="span" size="sm" weight="medium">
                        {_t("babacom_server|create|icon_label")}
                    </Text>
                    <Text as="span" size="sm" className={styles.hint}>
                        {_t("babacom_server|create|icon_hint")}
                    </Text>
                    {iconUrl && (
                        <Button
                            kind="tertiary"
                            size="md"
                            type="button"
                            className={styles.removeIcon}
                            onClick={() => vm.setIcon(null)}
                            disabled={busy}
                        >
                            {_t("babacom_server|create|remove_icon")}
                        </Button>
                    )}
                </div>
                <input
                    ref={fileInput}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(event) => {
                        vm.setIcon(event.target.files?.[0] ?? null);
                        // Let the same file be picked again after removing it
                        event.target.value = "";
                    }}
                />
            </div>

            <Form.Field name="serverName" serverInvalid={error === "nameRequired"}>
                <Form.Label>{_t("babacom_server|create|name_label")}</Form.Label>
                <Form.TextControl
                    value={name}
                    onChange={(event) => vm.setName(event.target.value)}
                    // Read-only rather than disabled while creating: Compound greys out a disabled field's hint
                    // below the contrast minimum, and the name still must not change mid-request
                    readOnly={busy}
                    aria-busy={busy}
                    maxLength={100}
                    aria-describedby={hintId}
                    autoFocus
                />
                {error === "nameRequired" ? (
                    <Form.ErrorMessage>{_t("babacom_server|create|name_required")}</Form.ErrorMessage>
                ) : (
                    <Form.HelpMessage id={hintId}>{_t("babacom_server|create|starter_channels")}</Form.HelpMessage>
                )}
            </Form.Field>

            {error === "failed" && (
                <Alert type="critical" title={_t("babacom_server|create|failed_title")}>
                    {_t("babacom_server|create|failed")}
                </Alert>
            )}

            <div className={styles.buttons}>
                <Button kind="tertiary" size="md" type="button" onClick={() => vm.cancel()} disabled={busy}>
                    {_t("action|cancel")}
                </Button>
                <Button kind="primary" size="md" type="submit" disabled={busy}>
                    {busy ? _t("babacom_server|create|creating") : _t("babacom_server|create|submit")}
                </Button>
            </div>
        </Form.Root>
    );
}
