/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React, { type JSX, useContext, useEffect } from "react";
import { type Room } from "matrix-js-sdk/src/matrix";
import { ChannelHeaderView, useCreateAutoDisposedViewModel } from "@element-hq/web-shared-components";

import { SDKContext } from "../../../contexts/SDKContext";
import { ChannelHeaderViewModel } from "../../../viewmodels/babacom-server/ChannelHeaderViewModel";
import { getChannelKind } from "../../../babacom/server/serverChannels";
import defaultDispatcher from "../../../dispatcher/dispatcher";
import { Action } from "../../../dispatcher/actions";
import { type FocusMessageSearchPayload } from "../../../dispatcher/payloads/FocusMessageSearchPayload";

interface ServerChannelHeaderProps {
    /** The open channel. */
    room: Room;
}

/** The header of a channel in a BabaCom server, shown instead of Element's room header. */
export function ServerChannelHeader({ room }: ServerChannelHeaderProps): JSX.Element {
    const sdkContext = useContext(SDKContext);
    const vm = useCreateAutoDisposedViewModel(
        () =>
            new ChannelHeaderViewModel({
                room,
                kind: getChannelKind(room),
                rightPanelStore: sdkContext.rightPanelStore,
                search: () =>
                    defaultDispatcher.dispatch<FocusMessageSearchPayload>({ action: Action.FocusMessageSearch }),
            }),
    );
    useEffect(() => vm.showMemberListIfPreferred(), [vm]);
    return <ChannelHeaderView vm={vm} />;
}
