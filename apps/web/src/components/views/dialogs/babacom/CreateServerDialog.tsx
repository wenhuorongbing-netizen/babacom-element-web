/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React, { type JSX } from "react";
import { type MatrixClient } from "matrix-js-sdk/src/matrix";
import { CreateServerView, useCreateAutoDisposedViewModel } from "@element-hq/web-shared-components";

import BaseDialog from "../BaseDialog";
import { _t } from "../../../../languageHandler";
import { CreateServerViewModel } from "../../../../viewmodels/babacom-server/CreateServerViewModel";
import { MatrixClientPeg } from "../../../../MatrixClientPeg";
import { type CreatedServer } from "../../../../babacom/server/createServer";
import { openServer } from "../../../../babacom/server/openServer";
import { OwnProfileStore } from "../../../../stores/OwnProfileStore";

interface CreateServerDialogProps {
    /** Called when the dialog closes, with the new server once one was created. */
    onFinished: (server?: CreatedServer) => void;
}

/**
 * The name used in the suggested server name: the display name, or the username part of the account ID before
 * the profile has loaded. The full account ID would make a long, technical-looking server name.
 */
export function ownServerOwnerName(client: MatrixClient): string {
    const userId = client.getSafeUserId();
    const displayName = OwnProfileStore.instance.displayName || client.getUser(userId)?.displayName;
    if (displayName && displayName !== userId) return displayName;
    return userId.slice(1).split(":")[0];
}

/** Dialog that creates a BabaCom server and then opens its text channel. */
export function CreateServerDialog({ onFinished }: CreateServerDialogProps): JSX.Element {
    const vm = useCreateAutoDisposedViewModel(() => {
        const client = MatrixClientPeg.safeGet();
        const ownName = ownServerOwnerName(client);
        return new CreateServerViewModel({
            client,
            defaultName: _t("babacom_server|create|default_name", { name: ownName }),
            onCreated: (server) => {
                onFinished(server);
                void openServer(client, server);
            },
            onCancel: () => onFinished(),
        });
    });

    return (
        <BaseDialog
            className="mx_CreateServerDialog"
            onFinished={() => vm.cancel()}
            title={_t("babacom_server|create|title")}
            hasCancel={true}
        >
            <CreateServerView vm={vm} />
        </BaseDialog>
    );
}
