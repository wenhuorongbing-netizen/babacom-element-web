/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React, { type JSX } from "react";
import { FriendsView, useCreateAutoDisposedViewModel } from "@element-hq/web-shared-components";

import { useMatrixClientContext } from "../../../contexts/MatrixClientContext";
import { type FriendsNavigation, FriendsViewModel } from "../../../viewmodels/babacom-home/FriendsViewModel";
import defaultDispatcher from "../../../dispatcher/dispatcher";
import { Action } from "../../../dispatcher/actions";
import { type ViewRoomPayload } from "../../../dispatcher/payloads/ViewRoomPayload";
import DMRoomMap from "../../../utils/DMRoomMap";
import { ensureDMExists } from "../../../createRoom";

/** The home screen of a BabaCom deployment: Discord's friends page in place of Element's welcome page. */
export function FriendsPage(): JSX.Element {
    const client = useMatrixClientContext();
    const vm = useCreateAutoDisposedViewModel(() => {
        const navigation: FriendsNavigation = {
            openRoom: (roomId) =>
                defaultDispatcher.dispatch<ViewRoomPayload>({
                    action: Action.ViewRoom,
                    room_id: roomId,
                    metricsTrigger: undefined,
                }),
            ensureDirectMessage: (userId) => ensureDMExists(client, userId),
        };
        return new FriendsViewModel({ client, directMessages: DMRoomMap.shared(), navigation });
    });
    return <FriendsView vm={vm} />;
}
