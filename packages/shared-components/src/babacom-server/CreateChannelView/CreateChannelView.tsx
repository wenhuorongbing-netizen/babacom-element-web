/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React, { type JSX, type ReactNode } from "react";
import { Alert, Button, Form, Text } from "@vector-im/compound-web";
import VolumeOnIcon from "@vector-im/compound-design-tokens/assets/web/icons/volume-on";

import { type ViewModel, useViewModel } from "../../core/viewmodel";
import { useI18n } from "../../core/i18n/i18nContext";
import styles from "./CreateChannelView.module.css";

/** Whether a channel is for text chat or voice. */
export type CreateChannelKind = "text" | "voice";

/** Why the channel could not be created. */
export type CreateChannelError = "nameRequired" | "failed";

/** Display state of the create-channel form. */
export interface CreateChannelViewSnapshot {
    kind: CreateChannelKind;
    /** The channel name as typed. */
    name: string;
    /** Whether the channel is being created, which disables the form. */
    busy: boolean;
    error: CreateChannelError | null;
}

interface CreateChannelViewActions {
    setKind: (kind: CreateChannelKind) => void;
    setName: (name: string) => void;
    /** Create the channel. */
    submit: () => void;
    cancel: () => void;
}

/** The create-channel form's data and actions. */
export type CreateChannelViewModel = ViewModel<CreateChannelViewSnapshot> & CreateChannelViewActions;

/** The form that creates a channel in a BabaCom server: a text or voice type, then a name. */
export function CreateChannelView({ vm }: { vm: CreateChannelViewModel }): JSX.Element {
    const { kind, name, busy, error } = useViewModel(vm);
    const { translate: _t } = useI18n();

    const option = (value: CreateChannelKind, icon: ReactNode, label: string, hint: string): JSX.Element => (
        <label className={styles.option} data-checked={kind === value}>
            <span className={styles.optionIcon} aria-hidden="true">
                {icon}
            </span>
            <span className={styles.optionText}>
                <Text as="span" size="md" weight="semibold">
                    {label}
                </Text>
                <Text as="span" size="sm" className={styles.hint}>
                    {hint}
                </Text>
            </span>
            <input
                className={styles.radio}
                type="radio"
                name="channelKind"
                value={value}
                checked={kind === value}
                disabled={busy}
                onChange={() => vm.setKind(value)}
            />
        </label>
    );

    return (
        <Form.Root
            className={styles.form}
            onSubmit={(event) => {
                event.preventDefault();
                vm.submit();
            }}
        >
            <div role="radiogroup" aria-label={_t("babacom_server|create_channel|kind_label")} className={styles.group}>
                <Text as="span" size="sm" weight="semibold" className={styles.groupLabel} aria-hidden="true">
                    {_t("babacom_server|create_channel|kind_label")}
                </Text>
                {option(
                    "text",
                    <span className={styles.hash}>#</span>,
                    _t("babacom_server|create_channel|text"),
                    _t("babacom_server|create_channel|text_hint"),
                )}
                {option(
                    "voice",
                    <VolumeOnIcon width={24} height={24} />,
                    _t("babacom_server|create_channel|voice"),
                    _t("babacom_server|create_channel|voice_hint"),
                )}
            </div>

            <Form.Field name="channelName" serverInvalid={error === "nameRequired"}>
                <Form.Label>{_t("babacom_server|create_channel|name_label")}</Form.Label>
                <div className={styles.nameRow}>
                    {kind === "text" && (
                        <span className={styles.namePrefix} aria-hidden="true">
                            #
                        </span>
                    )}
                    <Form.TextControl
                        className={styles.nameInput}
                        value={name}
                        onChange={(event) => vm.setName(event.target.value)}
                        // Read-only rather than disabled while creating: Compound greys out a disabled field's
                        // hint below the contrast minimum, and the name still must not change mid-request
                        readOnly={busy}
                        aria-busy={busy}
                        maxLength={100}
                        placeholder={
                            kind === "text"
                                ? _t("babacom_server|create_channel|text_placeholder")
                                : _t("babacom_server|create_channel|voice_placeholder")
                        }
                        autoFocus
                    />
                </div>
                {error === "nameRequired" && (
                    <Form.ErrorMessage>{_t("babacom_server|create_channel|name_required")}</Form.ErrorMessage>
                )}
            </Form.Field>

            {error === "failed" && (
                <Alert type="critical" title={_t("babacom_server|create_channel|failed_title")}>
                    {_t("babacom_server|create_channel|failed")}
                </Alert>
            )}

            <div className={styles.buttons}>
                <Button kind="tertiary" size="md" type="button" onClick={() => vm.cancel()} disabled={busy}>
                    {_t("action|cancel")}
                </Button>
                <Button kind="primary" size="md" type="submit" disabled={busy}>
                    {busy ? _t("babacom_server|create_channel|creating") : _t("babacom_server|create_channel|submit")}
                </Button>
            </div>
        </Form.Root>
    );
}
