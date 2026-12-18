/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import {
    BaseViewModel,
    type CreateServerViewModel as CreateServerViewModelContract,
    type CreateServerViewSnapshot,
} from "@element-hq/web-shared-components";
import { type MatrixClient } from "matrix-js-sdk/src/matrix";
import { logger } from "matrix-js-sdk/src/logger";

import { _t } from "../../languageHandler";
import { type CreatedServer, createServer } from "../../babacom/server/createServer";

interface Props {
    client: MatrixClient;
    /** The name the form starts with, such as "Alice's server". */
    defaultName: string;
    /** Called once the server and its starter channels exist. */
    onCreated: (server: CreatedServer) => void;
    /** Called when the person closes the form without creating anything. */
    onCancel: () => void;
    /** Makes a preview URL for the chosen icon; replaced in tests. */
    previewUrl?: { create: (file: File) => string; revoke: (url: string) => void };
}

/** Drives the create-server form. */
export class CreateServerViewModel
    extends BaseViewModel<CreateServerViewSnapshot, Props>
    implements CreateServerViewModelContract
{
    private icon: File | null = null;

    public constructor(props: Props) {
        super(props, { name: props.defaultName, iconUrl: null, busy: false, error: null });
        this.disposables.track(() => this.revokePreview());
    }

    private get previewUrl(): NonNullable<Props["previewUrl"]> {
        return (
            this.props.previewUrl ?? {
                create: (file) => URL.createObjectURL(file),
                revoke: (url) => URL.revokeObjectURL(url),
            }
        );
    }

    private revokePreview(): void {
        const { iconUrl } = this.snapshot.current;
        if (iconUrl) this.previewUrl.revoke(iconUrl);
    }

    public setName = (name: string): void => {
        this.snapshot.merge({ name, error: null });
    };

    public setIcon = (file: File | null): void => {
        this.revokePreview();
        this.icon = file;
        this.snapshot.merge({ iconUrl: file ? this.previewUrl.create(file) : null });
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
            const server = await createServer(
                this.props.client,
                name,
                {
                    textCategory: _t("babacom_server|starter|text_category"),
                    voiceCategory: _t("babacom_server|starter|voice_category"),
                    textChannel: _t("babacom_server|starter|text_channel"),
                    voiceChannel: _t("babacom_server|starter|voice_channel"),
                },
                this.icon ?? undefined,
            );
            this.props.onCreated(server);
        } catch (error) {
            logger.error("Could not create a BabaCom server", error);
            if (!this.isDisposed) this.snapshot.merge({ busy: false, error: "failed" });
        }
    };

    public cancel = (): void => {
        if (!this.snapshot.current.busy) this.props.onCancel();
    };
}
