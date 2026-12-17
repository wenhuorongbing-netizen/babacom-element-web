/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

/**
 * Why an {@link AccountAdmin} call failed.
 *
 * - `unreachable`: the admin service could not be reached or did not answer properly (for example the SSH tunnel is
 *   closed, the request timed out, or the server had an internal error). Trying again later may work.
 * - `notAdmin`: the signed-in user is not allowed to do this.
 * - `notFound`: the invite code or account does not exist.
 * - `rejected`: the server refused the request, for example because a value was invalid.
 */
export type AccountAdminErrorKind = "unreachable" | "notAdmin" | "notFound" | "rejected";

/**
 * The error every {@link AccountAdmin} method rejects with. The message is short and meant for the admin to read.
 */
export class AccountAdminError extends Error {
    public constructor(
        public readonly kind: AccountAdminErrorKind,
        message: string,
    ) {
        super(message);
        this.name = "AccountAdminError";
    }
}
