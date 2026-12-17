/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React, { type JSX } from "react";
import { AccountAdminView, useCreateAutoDisposedViewModel } from "@element-hq/web-shared-components";

import { type AccountAdmin } from "../../../../../babacom/admin/AccountAdmin";
import { AccountAdminViewModel } from "../../../../../viewmodels/settings/AccountAdminViewModel";
import SettingsTab from "../SettingsTab";

interface Props {
    /** The admin service, already checked to accept the signed-in user. */
    admin: AccountAdmin;
    /** The signed-in admin's own user ID. */
    ownUserId: string;
}

/** The BabaCom admin page in user settings: invite codes and member accounts. */
export function AccountAdminUserSettingsTab({ admin, ownUserId }: Props): JSX.Element {
    const vm = useCreateAutoDisposedViewModel(() => new AccountAdminViewModel({ admin, ownUserId }));
    return (
        <SettingsTab>
            <AccountAdminView vm={vm} />
        </SettingsTab>
    );
}
