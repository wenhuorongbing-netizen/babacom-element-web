/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React, { type JSX } from "react";
import { Alert, Button, Form } from "@vector-im/compound-web";

import { type ViewModel, useViewModel } from "../../core/viewmodel";
import { useI18n } from "../../core/i18n/i18nContext";
import styles from "./CreateCategoryView.module.css";

/** Why the category could not be created. */
export type CreateCategoryError = "nameRequired" | "failed";

/** Display state of the create-category form. */
export interface CreateCategoryViewSnapshot {
    /** The category name as typed. */
    name: string;
    /** Whether the category is being created, which disables the form. */
    busy: boolean;
    error: CreateCategoryError | null;
}

interface CreateCategoryViewActions {
    setName: (name: string) => void;
    /** Create the category. */
    submit: () => void;
    cancel: () => void;
}

/** The create-category form's data and actions. */
export type CreateCategoryViewModel = ViewModel<CreateCategoryViewSnapshot> & CreateCategoryViewActions;

/** The form that creates a channel category in a BabaCom server: just a name. */
export function CreateCategoryView({ vm }: { vm: CreateCategoryViewModel }): JSX.Element {
    const { name, busy, error } = useViewModel(vm);
    const { translate: _t } = useI18n();

    return (
        <Form.Root
            className={styles.form}
            onSubmit={(event) => {
                event.preventDefault();
                vm.submit();
            }}
        >
            <Form.Field name="categoryName" serverInvalid={error === "nameRequired"}>
                <Form.Label>{_t("babacom_server|create_category|name_label")}</Form.Label>
                <Form.TextControl
                    value={name}
                    onChange={(event) => vm.setName(event.target.value)}
                    // Read-only rather than disabled while creating, so the field keeps its contrast
                    readOnly={busy}
                    aria-busy={busy}
                    maxLength={100}
                    placeholder={_t("babacom_server|create_category|name_placeholder")}
                    autoFocus
                />
                {error === "nameRequired" && (
                    <Form.ErrorMessage>{_t("babacom_server|create_category|name_required")}</Form.ErrorMessage>
                )}
            </Form.Field>

            {error === "failed" && (
                <Alert type="critical" title={_t("babacom_server|create_category|failed_title")}>
                    {_t("babacom_server|create_category|failed")}
                </Alert>
            )}

            <div className={styles.buttons}>
                <Button kind="tertiary" size="md" type="button" onClick={() => vm.cancel()} disabled={busy}>
                    {_t("action|cancel")}
                </Button>
                <Button kind="primary" size="md" type="submit" disabled={busy}>
                    {busy ? _t("babacom_server|create_category|creating") : _t("babacom_server|create_category|submit")}
                </Button>
            </div>
        </Form.Root>
    );
}
