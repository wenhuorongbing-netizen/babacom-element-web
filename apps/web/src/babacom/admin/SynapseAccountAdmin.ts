/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import { type AccountAdmin, type AccountUser, type Invite, type NewInvite } from "./AccountAdmin";
import { AccountAdminError } from "./AccountAdminError";
import { generateTemporaryPassword } from "./temporaryPassword";

/** How long one request to the admin API may take before it counts as unreachable. */
const REQUEST_TIMEOUT_MS = 15_000;

/** Users fetched per page from the admin API. */
const USERS_PAGE_SIZE = 100;

/** Longest server error text passed on to the admin. */
const MAX_MESSAGE_LENGTH = 200;

/** A registration token as the Synapse admin API returns it. */
interface SynapseRegistrationToken {
    token: string;
    uses_allowed: number | null;
    pending: number;
    completed: number;
    expiry_time: number | null;
}

/** A user as the Synapse admin API v2 user list returns it. Older Synapse versions send 0 or 1 for the flags. */
interface SynapseUser {
    name: string;
    displayname?: string | null;
    admin?: boolean | number;
    deactivated?: boolean | number;
}

/** Where to reach the Synapse admin API and who is calling it. */
export interface SynapseAccountAdminOptions {
    /** Base URL of the Synapse admin API, such as `http://127.0.0.1:18760` through the SSH tunnel. */
    baseUrl: string;
    /** The signed-in admin's own access token. */
    accessToken: string;
    /** The signed-in admin's own user ID. */
    userId: string;
}

function toInvite(token: SynapseRegistrationToken): Invite {
    const usesAllowed = token.uses_allowed ?? null;
    return {
        code: token.token,
        usesAllowed,
        pending: token.pending,
        completed: token.completed,
        usesLeft: usesAllowed === null ? null : Math.max(0, usesAllowed - token.pending - token.completed),
        expiresAt: token.expiry_time === null || token.expiry_time === undefined ? null : new Date(token.expiry_time),
    };
}

function toAccountUser(user: SynapseUser): AccountUser {
    return {
        id: user.name,
        displayName: user.displayname || null,
        isAdmin: Boolean(user.admin),
        deactivated: Boolean(user.deactivated),
    };
}

/**
 * {@link AccountAdmin} on top of the Synapse admin API.
 *
 * Synapse error codes stay inside this class: callers only ever see an {@link AccountAdminError}.
 */
export class SynapseAccountAdmin implements AccountAdmin {
    private readonly baseUrl: string;
    private readonly accessToken: string;
    private readonly userId: string;

    public constructor(options: SynapseAccountAdminOptions) {
        this.baseUrl = options.baseUrl.replace(/\/+$/, "");
        this.accessToken = options.accessToken;
        this.userId = options.userId;
    }

    public async isAdmin(): Promise<boolean> {
        try {
            const body = await this.request<{ admin?: boolean }>(
                "GET",
                `/_synapse/admin/v1/users/${encodeURIComponent(this.userId)}/admin`,
            );
            return body.admin === true;
        } catch (error) {
            if (error instanceof AccountAdminError && error.kind === "notAdmin") return false;
            throw error;
        }
    }

    public async listInvites(): Promise<Invite[]> {
        const body = await this.request<{ registration_tokens?: SynapseRegistrationToken[] }>(
            "GET",
            "/_synapse/admin/v1/registration_tokens",
        );
        if (!Array.isArray(body.registration_tokens)) throw this.badResponse();
        return body.registration_tokens.map(toInvite);
    }

    public async createInvite(invite: NewInvite): Promise<Invite> {
        if (!Number.isInteger(invite.uses) || invite.uses < 1) {
            throw new AccountAdminError("rejected", "Uses must be a whole number of at least 1.");
        }
        const request: { uses_allowed: number; expiry_time?: number } = { uses_allowed: invite.uses };
        if (invite.expiresAt !== undefined) {
            const expiryTime = invite.expiresAt.getTime();
            if (Number.isNaN(expiryTime)) throw new AccountAdminError("rejected", "The expiry date is not valid.");
            request.expiry_time = expiryTime;
        }
        const body = await this.request<SynapseRegistrationToken>(
            "POST",
            "/_synapse/admin/v1/registration_tokens/new",
            request,
        );
        if (typeof body.token !== "string") throw this.badResponse();
        return toInvite(body);
    }

    public async revokeInvite(code: string): Promise<void> {
        await this.request("DELETE", `/_synapse/admin/v1/registration_tokens/${encodeURIComponent(code)}`);
    }

    public async listUsers(): Promise<AccountUser[]> {
        const users: AccountUser[] = [];
        const seenTokens = new Set<string>();
        let from: string | undefined;
        do {
            const query = new URLSearchParams({ guests: "false", deactivated: "true", limit: String(USERS_PAGE_SIZE) });
            if (from !== undefined) query.set("from", from);
            const body = await this.request<{ users?: SynapseUser[]; next_token?: string | number }>(
                "GET",
                `/_synapse/admin/v2/users?${query}`,
            );
            if (!Array.isArray(body.users)) throw this.badResponse();
            users.push(...body.users.map(toAccountUser));

            from = body.next_token === undefined || body.next_token === null ? undefined : String(body.next_token);
            // A server that hands back a page token it already gave would make this loop forever.
            if (from !== undefined && seenTokens.has(from)) throw this.badResponse();
            if (from !== undefined) seenTokens.add(from);
        } while (from !== undefined);
        return users;
    }

    public async resetPassword(userId: string): Promise<string> {
        const password = generateTemporaryPassword();
        await this.request("POST", `/_synapse/admin/v1/reset_password/${encodeURIComponent(userId)}`, {
            new_password: password,
            logout_devices: true,
        });
        return password;
    }

    public async deactivateUser(userId: string): Promise<void> {
        await this.request("POST", `/_synapse/admin/v1/deactivate/${encodeURIComponent(userId)}`, { erase: false });
    }

    /**
     * Sends one request to the admin API and returns the parsed JSON body.
     * Every failure, including a network error or a body that is not JSON, becomes an {@link AccountAdminError}.
     */
    private async request<T = unknown>(method: string, path: string, body?: object): Promise<T> {
        const headers: Record<string, string> = { Authorization: `Bearer ${this.accessToken}` };
        if (body !== undefined) headers["Content-Type"] = "application/json";

        let response: Response;
        try {
            response = await fetch(this.baseUrl + path, {
                method,
                headers,
                body: body === undefined ? undefined : JSON.stringify(body),
                signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
            });
        } catch {
            // fetch only rejects when no response arrived: connection refused (tunnel closed), DNS, CORS or timeout.
            throw new AccountAdminError("unreachable", "Could not reach the admin service.");
        }

        let parsed: unknown;
        try {
            parsed = await response.json();
        } catch {
            parsed = undefined;
        }

        if (!response.ok) throw this.errorFor(response.status, parsed);
        if (typeof parsed !== "object" || parsed === null) throw this.badResponse();
        return parsed as T;
    }

    private errorFor(status: number, body: unknown): AccountAdminError {
        const { errcode, error } = (typeof body === "object" && body !== null ? body : {}) as {
            errcode?: unknown;
            error?: unknown;
        };

        if (status === 401 || status === 403 || errcode === "M_FORBIDDEN") {
            return new AccountAdminError("notAdmin", "You are not allowed to do this.");
        }
        if (status === 404) return new AccountAdminError("notFound", "Not found.");
        if (status >= 400 && status < 500) {
            const message = typeof error === "string" && error.trim() ? error.trim() : `Request refused (${status}).`;
            return new AccountAdminError("rejected", message.slice(0, MAX_MESSAGE_LENGTH));
        }
        return new AccountAdminError("unreachable", `The admin service failed (${status}).`);
    }

    private badResponse(): AccountAdminError {
        return new AccountAdminError("unreachable", "The admin service sent an unexpected answer.");
    }
}
