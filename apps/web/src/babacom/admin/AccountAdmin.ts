/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

/**
 * An invite code that lets someone sign up to BabaCom.
 */
export interface Invite {
    /** The code the new member types when signing up. */
    code: string;
    /** How many sign-ups the code allows in total, or `null` for no limit. */
    usesAllowed: number | null;
    /** Sign-ups that have started with this code but not finished yet. */
    pending: number;
    /** Sign-ups that finished with this code. */
    completed: number;
    /** Sign-ups the code still allows, or `null` for no limit. */
    usesLeft: number | null;
    /** When the code stops working, or `null` if it never expires. */
    expiresAt: Date | null;
}

/**
 * What to create a new invite code with.
 */
export interface NewInvite {
    /** How many sign-ups the code allows: a whole number, at least 1. */
    uses: number;
    /** When the code stops working. Leave out for a code that never expires. */
    expiresAt?: Date;
}

/**
 * An account on the BabaCom server, as the admin page shows it.
 */
export interface AccountUser {
    /** The full user ID, such as `@alice:matrix.beidi.games`. */
    id: string;
    /** The display name, or `null` if the user has not set one. */
    displayName: string | null;
    /** Whether the account is a server admin. */
    isAdmin: boolean;
    /** Whether the account has been deactivated. */
    deactivated: boolean;
}

/**
 * Account administration for BabaCom: invite codes and member accounts.
 *
 * The admin page talks only to this interface, so the server behind it can be replaced. Every method rejects with an
 * {@link AccountAdminError} when it fails.
 */
export interface AccountAdmin {
    /** Whether the signed-in user may use the admin page. Resolves `false` rather than rejecting for a non-admin. */
    isAdmin(): Promise<boolean>;
    /** All invite codes, including used-up and expired ones. */
    listInvites(): Promise<Invite[]>;
    /** Creates a new invite code with a server-chosen code. */
    createInvite(invite: NewInvite): Promise<Invite>;
    /** Deletes an invite code so it can no longer be used. */
    revokeInvite(code: string): Promise<void>;
    /** All member accounts, including deactivated ones. Guest accounts are left out. */
    listUsers(): Promise<AccountUser[]>;
    /**
     * Gives the account a new random password and signs out all its devices.
     *
     * @returns the temporary password. It is not kept anywhere: show it to the admin once.
     */
    resetPassword(userId: string): Promise<string>;
    /** Deactivates the account. The account cannot sign in again and this cannot be undone. */
    deactivateUser(userId: string): Promise<void>;
}
