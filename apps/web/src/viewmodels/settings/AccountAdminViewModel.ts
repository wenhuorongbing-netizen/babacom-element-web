/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import {
    BaseViewModel,
    type AccountAdminInviteExpiry,
    type AccountAdminInviteItem,
    type AccountAdminNotice,
    type AccountAdminUserItem,
    type AccountAdminViewModel as AccountAdminViewModelContract,
    type AccountAdminViewSnapshot,
} from "@element-hq/web-shared-components";
import { logger } from "matrix-js-sdk/src/logger";

import { type AccountAdmin, type AccountUser, type Invite } from "../../babacom/admin/AccountAdmin";
import { AccountAdminError } from "../../babacom/admin/AccountAdminError";
import { formatFullDateNoDayNoTime } from "../../DateUtils";
import { copyPlaintext } from "../../utils/strings";

/** Most sign-ups one invite code may allow from the admin page. */
const MAX_INVITE_USES = 100;

const DAY_MS = 24 * 60 * 60 * 1000;

interface Props {
    /** Where invite codes and accounts come from. */
    admin: AccountAdmin;
    /** The signed-in admin's own user ID, whose row gets no actions. */
    ownUserId: string;
    /** Copies text to the clipboard and resolves whether it worked. */
    copy?: (text: string) => Promise<boolean>;
    /** The current time, for working out which invite codes have expired. */
    now?: () => Date;
}

function parseUses(text: string): number | null {
    if (!/^\d+$/.test(text.trim())) return null;
    const uses = Number(text);
    return uses >= 1 && uses <= MAX_INVITE_USES ? uses : null;
}

function errorOf(error: unknown): AccountAdminViewSnapshot["error"] {
    if (error instanceof AccountAdminError) {
        return error.kind === "rejected" ? { reason: "rejected", detail: error.message } : { reason: error.kind };
    }
    return { reason: "unreachable" };
}

/** Drives the BabaCom admin page: invite codes and member accounts. */
export class AccountAdminViewModel
    extends BaseViewModel<AccountAdminViewSnapshot, Props>
    implements AccountAdminViewModelContract
{
    private invites: Invite[] = [];
    private users: AccountUser[] = [];

    public constructor(props: Props) {
        super(props, {
            loading: true,
            error: null,
            invites: [],
            newInviteUses: "1",
            newInviteUsesInvalid: false,
            newInviteExpiry: "7",
            creatingInvite: false,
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

    private now(): Date {
        return this.props.now?.() ?? new Date();
    }

    private toInviteItem = (invite: Invite): AccountAdminInviteItem => ({
        code: invite.code,
        usesAllowed: invite.usesAllowed,
        completed: invite.completed,
        usesLeft: invite.usesLeft,
        expiresText: invite.expiresAt ? formatFullDateNoDayNoTime(invite.expiresAt) : null,
        expired: invite.expiresAt !== null && invite.expiresAt.getTime() <= this.now().getTime(),
    });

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

    private setInvites(invites: Invite[]): void {
        this.invites = invites;
        this.snapshot.merge({ invites: invites.map(this.toInviteItem) });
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
            const [invites, users] = await Promise.all([this.props.admin.listInvites(), this.props.admin.listUsers()]);
            if (this.isDisposed) return;
            this.setInvites(invites);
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

    public setNewInviteUses = (uses: string): void => {
        this.snapshot.merge({ newInviteUses: uses, newInviteUsesInvalid: parseUses(uses) === null });
    };

    public setNewInviteExpiry = (expiry: AccountAdminInviteExpiry): void => {
        this.snapshot.merge({ newInviteExpiry: expiry });
    };

    public createInvite = (): void => {
        const { newInviteUses, newInviteExpiry, creatingInvite } = this.snapshot.current;
        const uses = parseUses(newInviteUses);
        if (uses === null) {
            this.snapshot.merge({ newInviteUsesInvalid: true });
            return;
        }
        if (creatingInvite) return;
        const expiresAt =
            newInviteExpiry === "never" ? undefined : new Date(this.now().getTime() + Number(newInviteExpiry) * DAY_MS);

        this.snapshot.merge({ creatingInvite: true, error: null, notice: null });
        void this.props.admin
            .createInvite({ uses, expiresAt })
            .then((invite) => {
                if (this.isDisposed) return;
                this.setInvites([invite, ...this.invites.filter((other) => other.code !== invite.code)]);
                this.snapshot.merge({ notice: "inviteCreated" });
            })
            .catch((error: unknown) => this.fail(error, "creating an invite"))
            .finally(() => {
                if (!this.isDisposed) this.snapshot.merge({ creatingInvite: false });
            });
    };

    private copyText(text: string, success: AccountAdminNotice): void {
        void this.copy(text).then((copied) => {
            if (!this.isDisposed) this.snapshot.merge({ notice: copied ? success : "copyFailed" });
        });
    }

    public copyInvite = (code: string): void => {
        this.copyText(code, "inviteCopied");
    };

    public revokeInvite = (code: string): void => {
        if (this.snapshot.current.busyId) return;
        this.snapshot.merge({ busyId: code, error: null, notice: null });
        void this.props.admin
            .revokeInvite(code)
            .then(() => {
                if (this.isDisposed) return;
                this.setInvites(this.invites.filter((invite) => invite.code !== code));
                this.snapshot.merge({ notice: "inviteRevoked" });
            })
            .catch((error: unknown) => this.fail(error, "revoking an invite"))
            .finally(() => {
                if (!this.isDisposed) this.snapshot.merge({ busyId: null });
            });
    };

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
