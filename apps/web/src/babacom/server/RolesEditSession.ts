/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { type MatrixClient, type MatrixEvent, type Room, RoomStateEvent } from "matrix-js-sdk/src/matrix";
import { logger } from "matrix-js-sdk/src/logger";

import { EVERYONE_LEVEL, holds } from "./serverPermissions";
import { readRoles, type RolesChange, type RolesState, withChange } from "./serverRoles";
import { applyRolesChange, RolesChangeNotAllowedError, rolesChangeAllowed } from "./writeRoles";

/** Why a roles change was not written. */
export type RolesWriteError = "notAllowed" | "failed";

/**
 * A server's roles as one settings screen edits them. It keeps the state each change leaves behind until sync
 * brings it back, and re-reads the server when its state changes.
 */
export class RolesEditSession {
    private state: RolesState;
    private refreshTimer?: ReturnType<typeof setTimeout>;

    public constructor(
        private readonly client: MatrixClient,
        private readonly space: Room,
        /** Called whenever {@link current} changes. */
        private readonly onUpdate: () => void,
    ) {
        this.state = readRoles(space);
        client.on(RoomStateEvent.Events, this.onStateEvent);
    }

    /** The roles, power levels and member roles as the screen should show them. */
    public get current(): RolesState {
        return this.state;
    }

    /** The person's own Matrix ID. */
    public get me(): string {
        return this.client.getSafeUserId();
    }

    /** The person's own power level in the server. */
    public get myLevel(): number {
        return this.state.ledger.users[this.me] ?? EVERYONE_LEVEL;
    }

    /** Whether the person holds 管理身份组. */
    public get canManageRoles(): boolean {
        return holds(this.state.ledger.permissions, "manage_roles", this.myLevel);
    }

    /** Whether Matrix would accept this change from the person. */
    public allowed(change: RolesChange): boolean {
        return rolesChangeAllowed(this.client, this.state, change);
    }

    /** Write a change, returning why it failed, or null once it is written. */
    public async apply(change: RolesChange): Promise<RolesWriteError | null> {
        try {
            const sync = await applyRolesChange(this.client, this.space, this.state, change);
            if (sync.failed) logger.warn(`Could not update ${sync.failed} channels after a roles change`);
        } catch (error) {
            if (error instanceof RolesChangeNotAllowedError) return "notAllowed";
            logger.error("Could not save a BabaCom roles change", error);
            return "failed";
        }
        this.state = withChange(this.state, change);
        this.onUpdate();
        return null;
    }

    public dispose(): void {
        this.client.off(RoomStateEvent.Events, this.onStateEvent);
        clearTimeout(this.refreshTimer);
    }

    private onStateEvent = (event: MatrixEvent): void => {
        if (event.getRoomId() !== this.space.roomId) return;
        // One sync brings a change's events together, so read the server once they have all arrived
        clearTimeout(this.refreshTimer);
        this.refreshTimer = setTimeout(() => {
            this.state = readRoles(this.space);
            this.onUpdate();
        }, 0);
    };
}
