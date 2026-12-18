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
            fetchMock.mockResolvedValue(json(200, { users: [] }));
            await admin.listUsers();
            const [url, init] = lastCall();
            expect(url).toBe(`${BASE_URL}/_synapse/admin/v2/users?guests=false&deactivated=true&limit=100`);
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
            await expectError(admin.listUsers(), "unreachable");
        });

        it("rejects as unreachable when a success answer is not JSON", async () => {
            fetchMock.mockResolvedValue(new Response("<html></html>", { status: 200 }));
            await expectError(admin.listUsers(), "unreachable");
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
            const error = await expectError(admin.deactivateUser("@x:hs"), "rejected");
            expect(error.message).toBe("Request refused (409).");
        });

        it("shortens a long server reason", async () => {
            fetchMock.mockResolvedValue(json(400, { errcode: "M_UNKNOWN", error: "x".repeat(500) }));
            const error = await expectError(admin.resetPassword("@x:hs"), "rejected");
            expect(error.message).toHaveLength(200);
        });
    });
});
