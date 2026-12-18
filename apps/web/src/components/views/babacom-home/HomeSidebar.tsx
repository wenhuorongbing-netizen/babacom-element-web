/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React, { type JSX } from "react";
import { HomeSidebarView, useCreateAutoDisposedViewModel } from "@element-hq/web-shared-components";

import { useMatrixClientContext } from "../../../contexts/MatrixClientContext";
import { SDKContext } from "../../../contexts/SDKContext";
import {
    type HomeSidebarNavigation,
    HomeSidebarViewModel,
} from "../../../viewmodels/babacom-home/HomeSidebarViewModel";
import defaultDispatcher from "../../../dispatcher/dispatcher";
import { Action } from "../../../dispatcher/actions";
import { type ViewRoomPayload } from "../../../dispatcher/payloads/ViewRoomPayload";
import DMRoomMap from "../../../utils/DMRoomMap";
import { showStartChatInviteDialog } from "../../../RoomInvite";

/** The app's real destinations for the home sidebar's buttons. */
const appNavigation: HomeSidebarNavigation = {
    openRoom: (roomId) =>
        defaultDispatcher.dispatch<ViewRoomPayload>({
            action: Action.ViewRoom,
            room_id: roomId,
            metricsTrigger: "RoomList",
        }),
    openHome: () => defaultDispatcher.dispatch({ action: Action.ViewHomePage }),
    startDirectMessage: () => showStartChatInviteDialog(),
    search: () => defaultDispatcher.fire(Action.OpenSpotlight),
    openUserSettings: () => defaultDispatcher.dispatch({ action: Action.ViewUserSettings }),
};

/** The home sidebar of a BabaCom deployment, shown next to the server bar instead of Element's room list. */
export function HomeSidebar(): JSX.Element {
    const client = useMatrixClientContext();
    const sdkContext = React.useContext(SDKContext);
    const vm = useCreateAutoDisposedViewModel(
        () =>
            new HomeSidebarViewModel({
                client,
                roomViewStore: sdkContext.roomViewStore,
                spaces: sdkContext.spaceStore,
                directMessages: DMRoomMap.shared(),
                navigation: appNavigation,
            }),
    );
    return <HomeSidebarView vm={vm} />;
}
