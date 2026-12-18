/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import {
    BaseViewModel,
    type CreateCategoryViewModel as CreateCategoryViewModelContract,
    type CreateCategoryViewSnapshot,
} from "@element-hq/web-shared-components";
import { type MatrixClient } from "matrix-js-sdk/src/matrix";
import { logger } from "matrix-js-sdk/src/logger";

import { addCategory } from "../../babacom/server/serverCategories";

interface Props {
    client: MatrixClient;
    spaceId: string;
    /** Called with the new category's ID once it exists. */
    onCreated: (categoryId: string) => void;
    /** Called when the person closes the form without creating anything. */
    onCancel: () => void;
}

/** Drives the create-category form. */
export class CreateCategoryViewModel
    extends BaseViewModel<CreateCategoryViewSnapshot, Props>
    implements CreateCategoryViewModelContract
{
    public constructor(props: Props) {
        super(props, { name: "", busy: false, error: null });
    }

    public setName = (name: string): void => {
        this.snapshot.merge({ name, error: null });
    };

    public submit = async (): Promise<void> => {
        if (this.snapshot.current.busy) return;
        const name = this.snapshot.current.name.trim();
        if (!name) {
            this.snapshot.merge({ error: "nameRequired" });
            return;
        }

        this.snapshot.merge({ busy: true, error: null });
        try {
            this.props.onCreated(await addCategory(this.props.client, this.props.spaceId, name));
        } catch (error) {
            logger.error("Could not create a BabaCom category", error);
            if (!this.isDisposed) this.snapshot.merge({ busy: false, error: "failed" });
        }
    };

    public cancel = (): void => {
        if (!this.snapshot.current.busy) this.props.onCancel();
    };
}
