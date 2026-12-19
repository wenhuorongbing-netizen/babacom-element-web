/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import {
    BaseViewModel,
    type CreateChannelViewModel as CreateChannelViewModelContract,
    type CreateChannelViewSnapshot,
} from "@element-hq/web-shared-components";
import { type MatrixClient } from "matrix-js-sdk/src/matrix";
import { logger } from "matrix-js-sdk/src/logger";

import { createChannel } from "../../babacom/server/createServer";
import { nextChannelOrder, normaliseChannelName } from "../../babacom/server/serverCategories";
import { type ChannelKind } from "../../babacom/server/serverEvents";

interface Props {
    client: MatrixClient;
    spaceId: string;
    /** The category the channel is added to, at the end. */
    categoryId: string;
    /** The type the form starts with; text when omitted. */
    initialKind?: ChannelKind;
    /** Called once the channel exists, with its type. */
    onCreated: (roomId: string, kind: ChannelKind) => void;
    /** Called when the person closes the form without creating anything. */
    onCancel: () => void;
}

/** Drives the create-channel form. */
export class CreateChannelViewModel
    extends BaseViewModel<CreateChannelViewSnapshot, Props>
    implements CreateChannelViewModelContract
{
    public constructor(props: Props) {
        super(props, { kind: props.initialKind ?? "text", name: "", busy: false, error: null });
    }

    public setKind = (kind: ChannelKind): void => {
        this.snapshot.merge({ kind });
    };

    public setName = (name: string): void => {
        this.snapshot.merge({ name, error: null });
    };

    public submit = async (): Promise<void> => {
        if (this.snapshot.current.busy) return;
        const { kind } = this.snapshot.current;
        const name = normaliseChannelName(this.snapshot.current.name, kind);
        if (!name) {
            this.snapshot.merge({ error: "nameRequired" });
            return;
        }

        this.snapshot.merge({ busy: true, error: null });
        try {
            const { client, spaceId, categoryId } = this.props;
            const space = client.getRoom(spaceId);
            const order = space ? nextChannelOrder(space, categoryId) : undefined;
            const roomId = await createChannel(client, spaceId, name, kind, categoryId, { order });
            this.props.onCreated(roomId, kind);
        } catch (error) {
            logger.error("Could not create a BabaCom channel", error);
            if (!this.isDisposed) this.snapshot.merge({ busy: false, error: "failed" });
        }
    };

    public cancel = (): void => {
        if (!this.snapshot.current.busy) this.props.onCancel();
    };
}
