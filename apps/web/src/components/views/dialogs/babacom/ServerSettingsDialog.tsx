/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React, { type JSX, useMemo, useState } from "react";
import { type MatrixClient, type Room } from "matrix-js-sdk/src/matrix";
import { AdminIcon, GroupIcon, SettingsSolidIcon } from "@vector-im/compound-design-tokens/assets/web/icons";
import { ServerMembersView, ServerRolesView, useCreateAutoDisposedViewModel } from "@element-hq/web-shared-components";

import BaseDialog from "../BaseDialog";
import TabbedView, { Tab } from "../../../structures/TabbedView";
import SpaceSettingsGeneralTab from "../../spaces/SpaceSettingsGeneralTab";
import { _t, _td } from "../../../../languageHandler";
import { useDispatcher } from "../../../../hooks/useDispatcher";
import defaultDispatcher from "../../../../dispatcher/dispatcher";
import { Action } from "../../../../dispatcher/actions";
import { ServerRolesViewModel } from "../../../../viewmodels/babacom-server/ServerRolesViewModel";
import { ServerMembersViewModel } from "../../../../viewmodels/babacom-server/ServerMembersViewModel";
import { type NonEmptyArray } from "../../../../@types/common";

/** The pages of a server's settings. */
export enum ServerSettingsTab {
    Overview = "BABACOM_SERVER_OVERVIEW",
    Roles = "BABACOM_SERVER_ROLES",
    Members = "BABACOM_SERVER_MEMBERS",
}

interface PageProps {
    client: MatrixClient;
    space: Room;
}

function RolesPage({ client, space }: PageProps): JSX.Element {
    const vm = useCreateAutoDisposedViewModel(
        () => new ServerRolesViewModel({ client, space, newRoleName: _t("babacom_server|roles|new_role") }),
    );
    return <ServerRolesView vm={vm} />;
}

function MembersPage({ client, space }: PageProps): JSX.Element {
    const vm = useCreateAutoDisposedViewModel(() => new ServerMembersViewModel({ client, space }));
    return <ServerMembersView vm={vm} />;
}

interface ServerSettingsDialogProps {
    client: MatrixClient;
    /** The server being set up. */
    space: Room;
    initialTab?: ServerSettingsTab;
    onFinished: () => void;
}

/** A BabaCom server's settings, as on Discord: 概况, 身份组 and 成员. Replaces Element's space settings for servers. */
export function ServerSettingsDialog({
    client,
    space,
    initialTab = ServerSettingsTab.Overview,
    onFinished,
}: ServerSettingsDialogProps): JSX.Element {
    useDispatcher(defaultDispatcher, (payload) => {
        if (payload.action === Action.AfterLeaveRoom && payload.room_id === space.roomId) onFinished();
    });

    const tabs = useMemo(
        (): NonEmptyArray<Tab<ServerSettingsTab>> => [
            new Tab(
                ServerSettingsTab.Overview,
                _td("babacom_server|settings|overview"),
                <SettingsSolidIcon key={ServerSettingsTab.Overview} />,
                <SpaceSettingsGeneralTab key={ServerSettingsTab.Overview} matrixClient={client} space={space} />,
            ),
            new Tab(
                ServerSettingsTab.Roles,
                _td("babacom_server|settings|roles"),
                <AdminIcon key={ServerSettingsTab.Roles} />,
                <RolesPage key={ServerSettingsTab.Roles} client={client} space={space} />,
            ),
            new Tab(
                ServerSettingsTab.Members,
                _td("babacom_server|settings|members"),
                <GroupIcon key={ServerSettingsTab.Members} />,
                <MembersPage key={ServerSettingsTab.Members} client={client} space={space} />,
            ),
        ],
        [client, space],
    );
    const [activeTab, setActiveTab] = useState(initialTab);

    return (
        <BaseDialog
            title={_t("babacom_server|settings|title", { serverName: space.name })}
            className="mx_SpaceSettingsDialog"
            contentId="mx_SpaceSettingsDialog"
            onFinished={onFinished}
            fixedWidth={false}
        >
            <div className="mx_SpaceSettingsDialog_content" id="mx_SpaceSettingsDialog">
                <TabbedView tabs={tabs} activeTabId={activeTab} onChange={setActiveTab} />
            </div>
        </BaseDialog>
    );
}
