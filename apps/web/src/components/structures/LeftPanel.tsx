/*
Copyright 2024 New Vector Ltd.
Copyright 2020 The Matrix.org Foundation C.I.C.

SPDX-License-Identifier: AGPL-3.0-only OR GPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import React from "react";
import classNames from "classnames";
import { VoiceControlView, useCreateAutoDisposedViewModel } from "@element-hq/web-shared-components";

import type ResizeNotifier from "../../utils/ResizeNotifier";
import { MetaSpace, type SpaceKey, UPDATE_SELECTED_SPACE } from "../../stores/spaces";
import { RoomListPanel } from "../views/rooms/RoomListPanel";
import { SDKContext } from "../../contexts/SDKContext.ts";
import { useMatrixClientContext } from "../../contexts/MatrixClientContext";
import { VoiceControlViewModel } from "../../viewmodels/room/VoiceControlViewModel";
import { isBabacomServer, serversEnabled } from "../../babacom/server/serverState";
import { ServerSidebar } from "../views/babacom-server/ServerSidebar";
import { HomeSidebar } from "../views/babacom-home/HomeSidebar";

function VoiceControls(): React.JSX.Element {
    const client = useMatrixClientContext();
    const vm = useCreateAutoDisposedViewModel(() => new VoiceControlViewModel({ client }));
    return <VoiceControlView vm={vm} />;
}

interface IProps {
    isMinimized: boolean;
    resizeNotifier: ResizeNotifier;
}

interface IState {
    activeSpace: SpaceKey;
}

export default class LeftPanel extends React.Component<IProps, IState> {
    public static contextType = SDKContext;
    declare public context: React.ContextType<typeof SDKContext>;

    public constructor(props: IProps, context: React.ContextType<typeof SDKContext>) {
        super(props, context);

        this.state = {
            activeSpace: context.spaceStore.activeSpace,
        };
    }

    public componentDidMount(): void {
        this.context.spaceStore.on(UPDATE_SELECTED_SPACE, this.updateActiveSpace);
    }

    public componentWillUnmount(): void {
        this.context.spaceStore.off(UPDATE_SELECTED_SPACE, this.updateActiveSpace);
    }

    private updateActiveSpace = (activeSpace: SpaceKey): void => {
        this.setState({ activeSpace });
    };

    /** A BabaCom server gets its Discord-style channel sidebar; everything else keeps Element's room list. */
    private renderList(): React.ReactNode {
        const space = serversEnabled() ? this.context.spaceStore.activeSpaceRoom : null;
        if (space && isBabacomServer(space)) return <ServerSidebar key={space.roomId} space={space} />;
        if (serversEnabled() && this.state.activeSpace === MetaSpace.Home) return <HomeSidebar />;
        return <RoomListPanel activeSpace={this.state.activeSpace} />;
    }

    public render(): React.ReactNode {
        const containerClasses = classNames({
            mx_LeftPanel: true,
            mx_LeftPanel_minimized: this.props.isMinimized,
        });

        return (
            <div className={containerClasses}>
                <div className="mx_LeftPanel_roomListContainer">
                    {this.renderList()}
                    <VoiceControls />
                </div>
            </div>
        );
    }
}
