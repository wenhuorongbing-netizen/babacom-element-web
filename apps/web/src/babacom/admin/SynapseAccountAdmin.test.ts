/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";

import { AccountAdminError, type AccountAdminErrorKind } from "./AccountAdminError";
import { SynapseAccountAdmin } from "./SynapseAccountAdmin";
import { TEMPORARY_PASSWORD_ALPHABET, TEMPORARY_PASSWORD_LENGTH } from "./temporaryPassword";

const BASE_URL = "http://127.0.0.1:18760";
const TOKEN = "syt_admin_token";
const ADMIN_ID = "@ez-gamer:matrix.beidi.games";

function json(status: number, body: unknown): Response {
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

/** Every call made to the mocked fetch, as [url, init]. */
function calls(): Array<[string, RequestInit]> {
    return fetchMock.mock.calls as Array<[string, RequestInit]>;
}

function lastCall(): [string, RequestInit] {
    return calls()[calls().length - 1];
}

async function expectError(promise: Promise<unknown>, kind: AccountAdminErrorKind): Promise<AccountAdminError> {
    const error = await promise.then(
        () => {
            throw new Error("expected a rejection");
        },
        (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(AccountAdminError);
    expect((error as AccountAdminError).kind).toBe(kind);
    return error as AccountAdminError;
}

let fetchMock: Mock<typeof fetch>;
let admin: SynapseAccountAdmin;

beforeEach(() => {
    fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    admin = new SynapseAccountAdmin({ baseUrl: BASE_URL + "/", accessToken: TOKEN, userId: ADMIN_ID });
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("SynapseAccountAdmin", () => {
    describe("requests", () => {
        it("sends the admin's access token and trims a trailing slash from the base URL", async () => {
            fetchMock.mockResolvedValue(json(200, { registration_tokens: [] }));
            await admin.listInvites();
            const [url, init] = lastCall();
            expect(url).toBe(`${BASE_URL}/_synapse/admin/v1/registration_tokens`);
            expect(init.method).toBe("GET");
            expect(init.headers).toEqual({ Authorization: `Bearer ${TOKEN}` });
            expect(init.body).toBeUndefined();
            expect(init.signal).toBeInstanceOf(AbortSignal);
        });
    });

    describe("isAdmin", () => {
        it("asks about the signed-in user with the user ID encoded", async () => {
            fetchMock.mockResolvedValue(json(200, { admin: true }));
            await expect(admin.isAdmin()).resolves.toBe(true);
            expect(lastCall()[0]).toBe(`${BASE_URL}/_synapse/admin/v1/users/%40ez-gamer%3Amatrix.beidi.games/admin`);
        });

        it("resolves false when the server says the user is not an admin", async () => {
            fetchMock.mockResolvedValue(json(200, { admin: false }));
            await expect(admin.isAdmin()).resolves.toBe(false);
        });

        it("resolves false instead of rejecting when the server forbids the check", async () => {
            fetchMock.mockResolvedValue(json(403, { errcode: "M_FORBIDDEN", error: "You are not a server admin" }));
            await expect(admin.isAdmin()).resolves.toBe(false);
        });

        it("still rejects when the server cannot be reached", async () => {
            fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
            await expectError(admin.isAdmin(), "unreachable");
        });
    });

    describe("listInvites", () => {
        it("maps registration tokens to invites", async () => {
            fetchMock.mockResolvedValue(
                json(200, {
                    registration_tokens: [
                        { token: "abcd", uses_allowed: 3, pending: 1, completed: 1, expiry_time: 1_800_000_000_000 },
                        { token: "open", uses_allowed: null, pending: 0, completed: 5, expiry_time: null },
                        { token: "over", uses_allowed: 1, pending: 1, completed: 1, expiry_time: null },
                    ],
                }),
            );
            await expect(admin.listInvites()).resolves.toEqual([
                {
                    code: "abcd",
                    usesAllowed: 3,
                    pending: 1,
                    completed: 1,
                    usesLeft: 1,
                    expiresAt: new Date(1_800_000_000_000),
                },
                { code: "open", usesAllowed: null, pending: 0, completed: 5, usesLeft: null, expiresAt: null },
                { code: "over", usesAllowed: 1, pending: 1, completed: 1, usesLeft: 0, expiresAt: null },
            ]);
        });

        it("rejects as unreachable when the answer has no token list", async () => {
            fetchMock.mockResolvedValue(json(200, { something: "else" }));
            await expectError(admin.listInvites(), "unreachable");
        });
    });

    describe("createInvite", () => {
        const created = { token: "newcode", uses_allowed: 5, pending: 0, completed: 0, expiry_time: null };

        it("posts the number of uses and returns the new invite", async () => {
            fetchMock.mockResolvedValue(json(200, created));
            await expect(admin.createInvite({ uses: 5 })).resolves.toEqual({
                code: "newcode",
                usesAllowed: 5,
                pending: 0,
                completed: 0,
                usesLeft: 5,
                expiresAt: null,
            });
            const [url, init] = lastCall();
            expect(url).toBe(`${BASE_URL}/_synapse/admin/v1/registration_tokens/new`);
            expect(init.method).toBe("POST");
            expect(init.headers).toEqual({ "Authorization": `Bearer ${TOKEN}`, "Content-Type": "application/json" });
            expect(JSON.parse(init.body as string)).toEqual({ uses_allowed: 5 });
        });

        it("sends the expiry date in milliseconds", async () => {
            const expiresAt = new Date("2027-01-01T00:00:00Z");
            fetchMock.mockResolvedValue(json(200, { ...created, expiry_time: expiresAt.getTime() }));
            const invite = await admin.createInvite({ uses: 5, expiresAt });
            expect(JSON.parse(lastCall()[1].body as string)).toEqual({
                uses_allowed: 5,
                expiry_time: expiresAt.getTime(),
            });
            expect(invite.expiresAt).toEqual(expiresAt);
        });

        it.each([0, -1, 1.5, Number.NaN])("rejects %s uses without calling the server", async (uses) => {
            await expectError(admin.createInvite({ uses }), "rejected");
            expect(fetchMock).not.toHaveBeenCalled();
        });

        it("rejects an invalid expiry date without calling the server", async () => {
            await expectError(admin.createInvite({ uses: 1, expiresAt: new Date("nope") }), "rejected");
            expect(fetchMock).not.toHaveBeenCalled();
        });

        it("passes on the server's reason when it refuses, without its error code", async () => {
            fetchMock.mockResolvedValue(
                json(400, { errcode: "M_INVALID_PARAM", error: "expiry_time must not be in the past" }),
            );
            const error = await expectError(admin.createInvite({ uses: 1, expiresAt: new Date(0) }), "rejected");
            expect(error.message).toBe("expiry_time must not be in the past");
            expect(error.message).not.toContain("M_");
        });

        it("rejects as unreachable when the answer has no code", async () => {
            fetchMock.mockResolvedValue(json(200, {}));
            await expectError(admin.createInvite({ uses: 1 }), "unreachable");
        });
    });

    describe("revokeInvite", () => {
        it("deletes the code with it encoded", async () => {
            fetchMock.mockResolvedValue(json(200, {}));
            await admin.revokeInvite("a/b c");
            const [url, init] = lastCall();
            expect(url).toBe(`${BASE_URL}/_synapse/admin/v1/registration_tokens/a%2Fb%20c`);
            expect(init.method).toBe("DELETE");
        });

        it("rejects as notFound for an unknown code", async () => {
            fetchMock.mockResolvedValue(json(404, { errcode: "M_NOT_FOUND", error: "No such registration token" }));
            await expectError(admin.revokeInvite("gone"), "notFound");
        });
    });

    describe("listUsers", () => {
        it("follows page tokens, leaves out guests and keeps deactivated accounts", async () => {
            fetchMock
                .mockResolvedValueOnce(
                    json(200, {
                        users: [
                            { name: "@a:hs", displayname: "Alice", admin: true, deactivated: false },
                            { name: "@b:hs", displayname: "", admin: 0, deactivated: 1 },
                        ],
                        next_token: "2",
                        total: 3,
                    }),
                )
                .mockResolvedValueOnce(json(200, { users: [{ name: "@c:hs", displayname: null }], total: 3 }));

            await expect(admin.listUsers()).resolves.toEqual([
                { id: "@a:hs", displayName: "Alice", isAdmin: true, deactivated: false },
                { id: "@b:hs", displayName: null, isAdmin: false, deactivated: true },
                { id: "@c:hs", displayName: null, isAdmin: false, deactivated: false },
            ]);

            expect(calls()).toHaveLength(2);
            const first = new URL(calls()[0][0]);
            expect(first.origin + first.pathname).toBe(`${BASE_URL}/_synapse/admin/v2/users`);
            expect(first.searchParams.get("guests")).toBe("false");
            expect(first.searchParams.get("deactivated")).toBe("true");
            expect(first.searchParams.get("limit")).toBe("100");
            expect(first.searchParams.has("from")).toBe(false);
            expect(new URL(calls()[1][0]).searchParams.get("from")).toBe("2");
        });

        it("rejects as unreachable instead of looping when a page token repeats", async () => {
            fetchMock.mockImplementation(async () => json(200, { users: [], next_token: "1" }));
            await expectError(admin.listUsers(), "unreachable");
            expect(calls()).toHaveLength(2);
        });

        it("rejects as unreachable when the answer has no user list", async () => {
            fetchMock.mockResolvedValue(json(200, {}));
            await expectError(admin.listUsers(), "unreachable");
        });
    });

    describe("resetPassword", () => {
        it("sets a new temporary password, signs out all devices and returns the password", async () => {
            fetchMock.mockResolvedValue(json(200, {}));
            const password = await admin.resetPassword("@bob:matrix.beidi.games");

            const [url, init] = lastCall();
            expect(url).toBe(`${BASE_URL}/_synapse/admin/v1/reset_password/%40bob%3Amatrix.beidi.games`);
            expect(init.method).toBe("POST");
            expect(JSON.parse(init.body as string)).toEqual({ new_password: password, logout_devices: true });
            expect(password).toHaveLength(TEMPORARY_PASSWORD_LENGTH);
            expect([...password].every((c) => TEMPORARY_PASSWORD_ALPHABET.includes(c))).toBe(true);
        });

        it("makes a different password each time", async () => {
            fetchMock.mockImplementation(async () => json(200, {}));
            const first = await admin.resetPassword("@bob:hs");
            const second = await admin.resetPassword("@bob:hs");
            expect(first).not.toBe(second);
        });

        it("rejects as notFound for an unknown user", async () => {
            fetchMock.mockResolvedValue(json(404, { errcode: "M_NOT_FOUND", error: "User not found" }));
            await expectError(admin.resetPassword("@ghost:hs"), "notFound");
        });

        it("rejects when the server refuses the password", async () => {
            fetchMock.mockResolvedValue(
                json(400, { errcode: "M_WEAK_PASSWORD", error: "Password does not contain any symbols" }),
            );
            const error = await expectError(admin.resetPassword("@bob:hs"), "rejected");
            expect(error.message).toBe("Password does not contain any symbols");
        });
    });

    describe("deactivateUser", () => {
        it("deactivates the account without erasing it", async () => {
            fetchMock.mockResolvedValue(json(200, { id_server_unbind_result: "success" }));
            await admin.deactivateUser("@bob:matrix.beidi.games");
            const [url, init] = lastCall();
            expect(url).toBe(`${BASE_URL}/_synapse/admin/v1/deactivate/%40bob%3Amatrix.beidi.games`);
            expect(init.method).toBe("POST");
            expect(JSON.parse(init.body as string)).toEqual({ erase: false });
        });
    });

    describe("errors", () => {
        it("rejects as unreachable when the connection fails (tunnel closed)", async () => {
            fetchMock.mockRejectedValue(new TypeError("fetch failed"));
            await expectError(admin.deactivateUser("@bob:hs"), "unreachable");
        });

        it("rejects as unreachable when the request times out", async () => {
            fetchMock.mockRejectedValue(new DOMException("The operation timed out.", "TimeoutError"));
            await expectError(admin.listUsers(), "unreachable");
        });

        it("rejects as unreachable when the server fails", async () => {
            fetchMock.mockResolvedValue(json(502, { error: "Bad gateway" }));
            await expectError(admin.listInvites(), "unreachable");
        });

        it("rejects as unreachable when a success answer is not JSON", async () => {
            fetchMock.mockResolvedValue(new Response("<html></html>", { status: 200 }));
            await expectError(admin.listInvites(), "unreachable");
        });

        it.each([
            [403, { errcode: "M_FORBIDDEN", error: "You are not a server admin" }],
            [401, { errcode: "M_UNKNOWN_TOKEN", error: "Invalid access token passed." }],
            [400, { errcode: "M_FORBIDDEN", error: "Forbidden" }],
        ])("rejects as notAdmin for %s %o", async (status, body) => {
            fetchMock.mockResolvedValue(json(status, body));
            const error = await expectError(admin.listUsers(), "notAdmin");
            expect(error.message).not.toContain("M_");
        });

        it("rejects as notFound for 404", async () => {
            fetchMock.mockResolvedValue(json(404, { errcode: "M_NOT_FOUND", error: "User not found" }));
            const error = await expectError(admin.deactivateUser("@ghost:hs"), "notFound");
            expect(error.message).not.toContain("M_");
        });

        it("rejects other client errors with the status when the server gives no reason", async () => {
            fetchMock.mockResolvedValue(new Response("", { status: 409 }));
            const error = await expectError(admin.revokeInvite("x"), "rejected");
            expect(error.message).toBe("Request refused (409).");
        });

        it("shortens a long server reason", async () => {
            fetchMock.mockResolvedValue(json(400, { errcode: "M_UNKNOWN", error: "x".repeat(500) }));
            const error = await expectError(admin.createInvite({ uses: 1 }), "rejected");
            expect(error.message).toHaveLength(200);
        });
    });
});
