/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import {
    BaseViewModel,
    type ServerMemberRow,
    type ServerMembersError,
    type ServerMembersViewModel as ServerMembersViewModelContract,
    type ServerMembersViewSnapshot,
} from "@element-hq/web-shared-components";
import { type MatrixClient, type Room, RoomStateEvent } from "matrix-js-sdk/src/matrix";

import { EVERYONE_LEVEL, OWNER_LEVEL, roleLevel } from "../../babacom/server/serverPermissions";
import { type RolesChange, setMemberRoles } from "../../babacom/server/serverRoles";
import { RolesEditSession } from "../../babacom/server/RolesEditSession";
import { mediaFromMxc } from "../../customisations/Media";

/** Size of a member's avatar on the page. */
const AVATAR_PX = 36;

interface Props {
    client: MatrixClient;
    /** The server whose members are listed. */
    space: Room;
}

/** Drives a server's 成员 settings page, where people who manage roles give and take them. */
export class ServerMembersViewModel
    extends BaseViewModel<ServerMembersViewSnapshot, Props>
    implements ServerMembersViewModelContract
{
    private readonly session: RolesEditSession;

    public constructor(props: Props) {
        super(props, { members: [], query: "", busy: false, error: null });
        this.session = new RolesEditSession(props.client, props.space, () => this.refresh());
        this.disposables.track(() => this.session.dispose());
        // Joins and leaves change the list
        this.disposables.trackListener(props.space, RoomStateEvent.Members, () => this.refresh());
        this.refresh();
    }

    public setQuery = (query: string): void => {
        this.snapshot.merge({ query, members: this.rows(query) });
    };

    public addRole = (userId: string, roleId: string): void => {
        const held = this.session.current.members.get(userId) ?? [];
        void this.apply(setMemberRoles(this.session.current, userId, [...held, roleId]));
    };

    public removeRole = (userId: string, roleId: string): void => {
        const held = this.session.current.members.get(userId) ?? [];
        void this.apply(
            setMemberRoles(
                this.session.current,
                userId,
                held.filter((id) => id !== roleId),
            ),
        );
    };

    private async apply(change: RolesChange): Promise<void> {
        if (this.snapshot.current.busy) return;
        this.snapshot.merge({ busy: true, error: null });
        const error: ServerMembersError | null = await this.session.apply(change);
        if (!this.isDisposed) this.snapshot.merge({ busy: false, error });
    }

    private refresh(): void {
        this.snapshot.merge({ members: this.rows(this.snapshot.current.query) });
    }

    /** The members matching the search, owners first, then by name. */
    private rows(query: string): ServerMemberRow[] {
        const { session } = this;
        const state = session.current;
        const myLevel = session.myLevel;
        const needle = query.trim().toLowerCase();

        const rows = this.props.space.getJoinedMembers().map((member): ServerMemberRow => {
            const level = state.ledger.users[member.userId] ?? EVERYONE_LEVEL;
            const held = state.members.get(member.userId) ?? [];
            // Matrix lets nobody change someone at or above their own level, except themself
            const changeable = session.canManageRoles && (level < myLevel || member.userId === session.me);
            // Like Discord, only roles below the person's own highest role can be given or taken
            const manageable = (index: number): boolean => changeable && roleLevel(index) < myLevel;
            const mxc = member.getMxcAvatarUrl();
            return {
                userId: member.userId,
                name: member.name,
                avatarUrl: mxc ? (mediaFromMxc(mxc).getSquareThumbnailHttp(AVATAR_PX) ?? undefined) : undefined,
                owner: level >= OWNER_LEVEL,
                roles: state.roles.flatMap((role, index) =>
                    held.includes(role.id)
                        ? [{ id: role.id, name: role.name, color: role.color, removable: manageable(index) }]
                        : [],
                ),
                assignable: state.roles.flatMap((role, index) =>
                    !held.includes(role.id) && manageable(index)
                        ? [{ id: role.id, name: role.name, color: role.color }]
                        : [],
                ),
            };
        });

        return rows
            .filter(
                (row) =>
                    !needle || row.name.toLowerCase().includes(needle) || row.userId.toLowerCase().includes(needle),
            )
            .sort((a, b) => Number(b.owner) - Number(a.owner) || a.name.localeCompare(b.name));
    }
}
