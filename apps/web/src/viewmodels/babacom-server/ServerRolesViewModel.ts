/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import {
    BaseViewModel,
    type ServerRoleEditor,
    type ServerRolesError,
    type ServerRolesViewModel as ServerRolesViewModelContract,
    type ServerRolesViewSnapshot,
} from "@element-hq/web-shared-components";
import { type MatrixClient, type Room } from "matrix-js-sdk/src/matrix";

import { MAX_ROLES, PERMISSIONS, type Permission, roleLevel } from "../../babacom/server/serverPermissions";
import {
    createRole,
    deleteRole,
    EVERYONE,
    levelOf,
    permissionState,
    reorderRoles,
    type RolesChange,
    setPermission,
    updateRole,
} from "../../babacom/server/serverRoles";
import { RolesEditSession } from "../../babacom/server/RolesEditSession";

interface Props {
    client: MatrixClient;
    /** The server whose roles are edited. */
    space: Room;
    /** Name given to a role when it is created. */
    newRoleName: string;
}

/** Shown for the moment before the roles are read. */
const LOADING: ServerRolesViewSnapshot = {
    roles: [],
    selectedId: EVERYONE,
    editor: {
        id: EVERYONE,
        name: "",
        color: null,
        hoist: false,
        editable: false,
        permissions: [],
        canMoveUp: false,
        canMoveDown: false,
        canDelete: false,
        confirmingDelete: false,
    },
    canCreate: false,
    busy: true,
    error: null,
};

/** Drives a server's 身份组 settings page. */
export class ServerRolesViewModel
    extends BaseViewModel<ServerRolesViewSnapshot, Props>
    implements ServerRolesViewModelContract
{
    private readonly session: RolesEditSession;
    private selectedId: string;
    /** The name being typed, until it is saved. */
    private draftName: string | null;
    private confirmingDelete: boolean;
    private busy: boolean;
    private error: ServerRolesError | null;

    public constructor(props: Props) {
        super(props, LOADING);
        this.draftName = null;
        this.confirmingDelete = false;
        this.busy = false;
        this.error = null;
        this.session = new RolesEditSession(props.client, props.space, () => this.refresh());
        this.disposables.track(() => this.session.dispose());
        this.selectedId = this.session.current.roles[0]?.id ?? EVERYONE;
        this.refresh();
    }

    public select = (roleId: string): void => {
        this.selectedId = roleId;
        this.draftName = null;
        this.confirmingDelete = false;
        this.error = null;
        this.refresh();
    };

    public createRole = async (): Promise<void> => {
        const role = { id: crypto.randomUUID(), name: this.props.newRoleName, color: null, hoist: false };
        if (await this.apply(createRole(this.session.current, role))) this.select(role.id);
    };

    public setName = (name: string): void => {
        this.draftName = name;
        if (this.error === "nameRequired") this.error = null;
        this.refresh();
    };

    public saveName = async (): Promise<void> => {
        if (this.draftName === null || this.selectedId === EVERYONE) return;
        const name = this.draftName.trim();
        if (!name) {
            this.error = "nameRequired";
            this.refresh();
            return;
        }
        const current = this.session.current.roles.find((role) => role.id === this.selectedId);
        if (
            name !== current?.name &&
            !(await this.apply(updateRole(this.session.current, this.selectedId, { name })))
        ) {
            return;
        }
        this.draftName = null;
        this.refresh();
    };

    public setColor = (color: string | null): void => {
        void this.apply(updateRole(this.session.current, this.selectedId, { color }));
    };

    public setHoist = (hoist: boolean): void => {
        void this.apply(updateRole(this.session.current, this.selectedId, { hoist }));
    };

    public setPermission = (permission: Permission, on: boolean): void => {
        void this.apply(setPermission(this.session.current, this.selectedId, permission, on));
    };

    public moveUp = (): void => this.move(-1);

    public moveDown = (): void => this.move(1);

    /** The first click asks to confirm, the second deletes. */
    public deleteRole = async (): Promise<void> => {
        if (!this.confirmingDelete) {
            this.confirmingDelete = true;
            this.refresh();
            return;
        }
        if (await this.apply(deleteRole(this.session.current, this.selectedId))) {
            this.select(this.session.current.roles[0]?.id ?? EVERYONE);
        }
    };

    public cancelDelete = (): void => {
        this.confirmingDelete = false;
        this.refresh();
    };

    /** The role order with the selected role moved by one place, or null at the end of the list. */
    private moved(by: -1 | 1): string[] | null {
        const order = this.session.current.roles.map((role) => role.id);
        const from = order.indexOf(this.selectedId);
        const to = from + by;
        if (from < 0 || to < 0 || to >= order.length) return null;
        [order[from], order[to]] = [order[to], order[from]];
        return order;
    }

    private move(by: -1 | 1): void {
        const order = this.moved(by);
        if (order) void this.apply(reorderRoles(this.session.current, order));
    }

    /** Write a change, returning whether it was written. */
    private async apply(change: RolesChange): Promise<boolean> {
        if (this.busy) return false;
        this.busy = true;
        this.error = null;
        this.refresh();
        const error = await this.session.apply(change);
        if (this.isDisposed) return false;
        this.busy = false;
        this.error = error;
        this.refresh();
        return error === null;
    }

    private refresh(): void {
        if (this.selectedId !== EVERYONE && !this.session.current.roles.some((role) => role.id === this.selectedId)) {
            // Someone else deleted the role
            this.selectedId = this.session.current.roles[0]?.id ?? EVERYONE;
            this.draftName = null;
            this.confirmingDelete = false;
        }
        this.snapshot.set(this.build());
    }

    private build(): ServerRolesViewSnapshot {
        const { session, selectedId } = this;
        const state = session.current;
        const myLevel = session.myLevel;
        const level = levelOf(state, selectedId);
        // Like Discord, a role can only be changed by someone whose own highest role is above it
        const editable = session.canManageRoles && level < myLevel;
        const allowed = (change: () => RolesChange): boolean => editable && session.allowed(change());
        const movable = (by: -1 | 1): boolean => {
            const order = this.moved(by);
            const neighbour = state.roles.findIndex((role) => role.id === selectedId) + by;
            return order !== null && roleLevel(neighbour) < myLevel && allowed(() => reorderRoles(state, order));
        };
        const role = state.roles.find((r) => r.id === selectedId);
        const isRole = selectedId !== EVERYONE;

        const editor: ServerRoleEditor = {
            id: selectedId,
            name: this.draftName ?? role?.name ?? "",
            color: role?.color ?? null,
            hoist: role?.hoist ?? false,
            editable,
            permissions: PERMISSIONS.map((permission) => {
                const shown = permissionState(state.ledger.permissions, permission, level);
                return {
                    id: permission,
                    state: shown,
                    editable:
                        shown !== "inherited" &&
                        allowed(() => setPermission(state, selectedId, permission, shown === "off")),
                };
            }),
            canMoveUp: isRole && movable(-1),
            canMoveDown: isRole && movable(1),
            canDelete: isRole && allowed(() => deleteRole(state, selectedId)),
            confirmingDelete: this.confirmingDelete,
        };

        const counts = new Map<string, number>();
        for (const held of state.members.values()) {
            for (const id of held) counts.set(id, (counts.get(id) ?? 0) + 1);
        }
        return {
            roles: [
                ...state.roles.map((r) => ({
                    id: r.id,
                    name: r.name,
                    color: r.color,
                    memberCount: counts.get(r.id) ?? 0,
                })),
                { id: EVERYONE, name: "@everyone", color: null, memberCount: this.props.space.getJoinedMemberCount() },
            ],
            selectedId,
            editor,
            canCreate: session.canManageRoles && state.roles.length < MAX_ROLES,
            busy: this.busy,
            error: this.error,
        };
    }
}
