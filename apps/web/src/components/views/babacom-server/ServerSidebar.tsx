/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React, { type JSX } from "react";
import { type Room } from "matrix-js-sdk/src/matrix";
import { ServerSidebarView, useCreateAutoDisposedViewModel } from "@element-hq/web-shared-components";

import { useMatrixClientContext } from "../../../contexts/MatrixClientContext";
import { SDKContext } from "../../../contexts/SDKContext";
import {
    type ServerSidebarNavigation,
    ServerSidebarViewModel,
} from "../../../viewmodels/babacom-server/ServerSidebarViewModel";
import defaultDispatcher from "../../../dispatcher/dispatcher";
import { Action } from "../../../dispatcher/actions";
import { type ViewRoomPayload } from "../../../dispatcher/payloads/ViewRoomPayload";
import Modal from "../../../Modal";
import { leaveSpace } from "../../../utils/leave-behaviour";
import { showSpaceInvite, showSpaceSettings } from "../../../utils/space";
import { CreateChannelDialog } from "../dialogs/babacom/CreateChannelDialog";
import { CreateCategoryDialog } from "../dialogs/babacom/CreateCategoryDialog";

/** The app's real destinations for the sidebar's buttons. */
export const appNavigation: ServerSidebarNavigation = {
    openRoom: (roomId) =>
        defaultDispatcher.dispatch<ViewRoomPayload>({
            action: Action.ViewRoom,
            room_id: roomId,
            metricsTrigger: "RoomList",
        }),
    createChannel: (space, categoryId) =>
        Modal.createDialog(CreateChannelDialog, { space, categoryId: categoryId ?? "" }),
    createCategory: (space) => Modal.createDialog(CreateCategoryDialog, { space }),
    invite: (space) => showSpaceInvite(space),
    openServerSettings: (space) => showSpaceSettings(space),
    leaveServer: (space) => leaveSpace(space),
    openUserSettings: () => defaultDispatcher.dispatch({ action: Action.ViewUserSettings }),
};

interface ServerSidebarProps {
    /** The open BabaCom server. */
    space: Room;
}

/** The channel sidebar of a BabaCom server, shown next to the server bar instead of Element's room list. */
export function ServerSidebar({ space }: ServerSidebarProps): JSX.Element {
    const client = useMatrixClientContext();
    const sdkContext = React.useContext(SDKContext);
    const vm = useCreateAutoDisposedViewModel(
        () =>
            new ServerSidebarViewModel({
                client,
                space,
                roomViewStore: sdkContext.roomViewStore,
                navigation: appNavigation,
            }),
    );
    return <ServerSidebarView vm={vm} />;
}
