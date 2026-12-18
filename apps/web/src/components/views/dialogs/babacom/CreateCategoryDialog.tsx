/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React, { type JSX } from "react";
import { type Room } from "matrix-js-sdk/src/matrix";
import { CreateCategoryView, useCreateAutoDisposedViewModel } from "@element-hq/web-shared-components";

import BaseDialog from "../BaseDialog";
import { _t } from "../../../../languageHandler";
import { CreateCategoryViewModel } from "../../../../viewmodels/babacom-server/CreateCategoryViewModel";
import { MatrixClientPeg } from "../../../../MatrixClientPeg";

interface CreateCategoryDialogProps {
    /** The server the category is added to. */
    space: Room;
    /** Called when the dialog closes, with the new category's ID once one was created. */
    onFinished: (categoryId?: string) => void;
}

/** Dialog that adds a channel category to a BabaCom server. */
export function CreateCategoryDialog({ space, onFinished }: CreateCategoryDialogProps): JSX.Element {
    const vm = useCreateAutoDisposedViewModel(
        () =>
            new CreateCategoryViewModel({
                client: MatrixClientPeg.safeGet(),
                spaceId: space.roomId,
                onCreated: (categoryId) => onFinished(categoryId),
                onCancel: () => onFinished(),
            }),
    );

    return (
        <BaseDialog
            className="mx_CreateCategoryDialog"
            onFinished={() => vm.cancel()}
            title={_t("babacom_server|create_category|title")}
            hasCancel={true}
        >
            <CreateCategoryView vm={vm} />
        </BaseDialog>
    );
}
