/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import {
    BaseViewModel,
    type AccountAdminNotice,
    type AccountAdminUserItem,
    type AccountAdminViewModel as AccountAdminViewModelContract,
    type AccountAdminViewSnapshot,
} from "@element-hq/web-shared-components";
import { logger } from "matrix-js-sdk/src/logger";

import { type AccountAdmin, type AccountUser } from "../../babacom/admin/AccountAdmin";
import { AccountAdminError } from "../../babacom/admin/AccountAdminError";
import { copyPlaintext } from "../../utils/strings";

interface Props {
    /** Where accounts come from. */
    admin: AccountAdmin;
    /** The signed-in admin's own user ID, whose row gets no actions. */
    ownUserId: string;
    /** Copies text to the clipboard and resolves whether it worked. */
    copy?: (text: string) => Promise<boolean>;
}

function errorOf(error: unknown): AccountAdminViewSnapshot["error"] {
    if (error instanceof AccountAdminError) {
        return error.kind === "rejected" ? { reason: "rejected", detail: error.message } : { reason: error.kind };
    }
    return { reason: "unreachable" };
}

/** Drives the BabaCom admin page: member accounts. */
export class AccountAdminViewModel
    extends BaseViewModel<AccountAdminViewSnapshot, Props>
    implements AccountAdminViewModelContract
{
    private users: AccountUser[] = [];

    public constructor(props: Props) {
        super(props, {
            loading: true,
            error: null,
            users: [],
            busyId: null,
            temporaryPassword: null,
            confirmDeactivate: null,
            notice: null,
        });
        void this.load();
    }

    private get copy(): (text: string) => Promise<boolean> {
        return this.props.copy ?? copyPlaintext;
    }

    private toUserItem = (user: AccountUser): AccountAdminUserItem => ({
        id: user.id,
        displayName: user.displayName,
        isAdmin: user.isAdmin,
        deactivated: user.deactivated,
        isSelf: user.id === this.props.ownUserId,
    });

    private nameOf(userId: string): string {
        return this.users.find((user) => user.id === userId)?.displayName ?? userId;
    }

    private setUsers(users: AccountUser[]): void {
        this.users = users;
        this.snapshot.merge({ users: users.map(this.toUserItem) });
    }

    private fail(error: unknown, action: string): void {
        if (this.isDisposed) return;
        const shown = errorOf(error);
        if (error instanceof AccountAdminError) {
            logger.warn(`Account admin: ${action} failed (${error.kind})`);
        } else {
            // Not a server answer but a bug on our side: keep the whole error for the console.
            logger.error(`Account admin: ${action} failed`, error);
        }
        this.snapshot.merge({ error: shown, notice: null });
    }

    private async load(): Promise<void> {
        this.snapshot.merge({ loading: true, error: null });
        try {
            const users = await this.props.admin.listUsers();
            if (this.isDisposed) return;
            this.setUsers(users);
        } catch (error) {
            this.fail(error, "loading");
        } finally {
            if (!this.isDisposed) this.snapshot.merge({ loading: false });
        }
    }

    public refresh = (): void => {
        void this.load();
    };

    private copyText(text: string, success: AccountAdminNotice): void {
        void this.copy(text).then((copied) => {
            if (!this.isDisposed) this.snapshot.merge({ notice: copied ? success : "copyFailed" });
        });
    }

    public resetPassword = (userId: string): void => {
        if (this.snapshot.current.busyId || userId === this.props.ownUserId) return;
        this.snapshot.merge({ busyId: userId, error: null, notice: null, temporaryPassword: null });
        void this.props.admin
            .resetPassword(userId)
            .then((password) => {
                if (this.isDisposed) return;
                this.snapshot.merge({ temporaryPassword: { userId, userName: this.nameOf(userId), password } });
            })
            .catch((error: unknown) => this.fail(error, "resetting a password"))
            .finally(() => {
                if (!this.isDisposed) this.snapshot.merge({ busyId: null });
            });
    };

    public copyTemporaryPassword = (): void => {
        const shown = this.snapshot.current.temporaryPassword;
        if (shown) this.copyText(shown.password, "passwordCopied");
    };

    public dismissTemporaryPassword = (): void => {
        this.snapshot.merge({ temporaryPassword: null });
    };

    public askDeactivate = (userId: string): void => {
        if (userId === this.props.ownUserId) return;
        this.snapshot.merge({ confirmDeactivate: { userId, userName: this.nameOf(userId) }, notice: null });
    };

    public cancelDeactivate = (): void => {
        this.snapshot.merge({ confirmDeactivate: null });
    };

    public confirmDeactivate = (): void => {
        const target = this.snapshot.current.confirmDeactivate;
        if (!target || this.snapshot.current.busyId) return;
        const { userId } = target;
        this.snapshot.merge({ busyId: userId, error: null, notice: null });
        void this.props.admin
            .deactivateUser(userId)
            .then(() => {
                if (this.isDisposed) return;
                this.setUsers(this.users.map((user) => (user.id === userId ? { ...user, deactivated: true } : user)));
                this.snapshot.merge({ confirmDeactivate: null, notice: "userDeactivated" });
            })
            .catch((error: unknown) => this.fail(error, "deactivating an account"))
            .finally(() => {
                if (!this.isDisposed) this.snapshot.merge({ busyId: null });
            });
    };
}
