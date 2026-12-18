/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React, { type JSX } from "react";
import { type Room } from "matrix-js-sdk/src/matrix";
import { CreateChannelView, useCreateAutoDisposedViewModel } from "@element-hq/web-shared-components";

import BaseDialog from "../BaseDialog";
import { _t } from "../../../../languageHandler";
import { CreateChannelViewModel } from "../../../../viewmodels/babacom-server/CreateChannelViewModel";
import { MatrixClientPeg } from "../../../../MatrixClientPeg";
import { type ChannelKind } from "../../../../babacom/server/serverEvents";
import defaultDispatcher from "../../../../dispatcher/dispatcher";
import { Action } from "../../../../dispatcher/actions";
import { type ViewRoomPayload } from "../../../../dispatcher/payloads/ViewRoomPayload";

interface CreateChannelDialogProps {
    /** The server the channel is added to. */
    space: Room;
    /** The category the channel goes in, at the end. */
    categoryId: string;
    /** The type the form starts with; text when omitted. */
    initialKind?: ChannelKind;
    /** Called when the dialog closes, with the new channel's room ID once one was created. */
    onFinished: (roomId?: string) => void;
}

/** Dialog that creates a channel in a BabaCom server and opens it when it is a text channel. */
export function CreateChannelDialog({
    space,
    categoryId,
    initialKind,
    onFinished,
}: CreateChannelDialogProps): JSX.Element {
    const vm = useCreateAutoDisposedViewModel(
        () =>
            new CreateChannelViewModel({
                client: MatrixClientPeg.safeGet(),
                spaceId: space.roomId,
                categoryId,
                initialKind,
                onCreated: (roomId, kind) => {
                    onFinished(roomId);
                    // Only text channels have a timeline to open; voice channels are joined from the list
                    if (kind === "text") {
                        defaultDispatcher.dispatch<ViewRoomPayload>({
                            action: Action.ViewRoom,
                            room_id: roomId,
                            metricsTrigger: undefined,
                        });
                    }
                },
                onCancel: () => onFinished(),
            }),
    );

    return (
        <BaseDialog
            className="mx_CreateChannelDialog"
            onFinished={() => vm.cancel()}
            title={_t("babacom_server|create_channel|title")}
            hasCancel={true}
        >
            <CreateChannelView vm={vm} />
        </BaseDialog>
    );
}
