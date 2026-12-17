/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "test-utils-rtl";
import { type MatrixClient } from "matrix-js-sdk/src/matrix";

import { useAccountAdmin } from "./useAccountAdmin";
import { SynapseAccountAdmin } from "./SynapseAccountAdmin";
import { AccountAdminError } from "./AccountAdminError";
import SdkConfig from "../../SdkConfig";

const BASE_URL = "http://127.0.0.1:18760";

const client = {
    getAccessToken: () => "secret-token",
    getUserId: () => "@ez-gamer:example.org",
} as unknown as MatrixClient;

describe("useAccountAdmin", () => {
    beforeEach(() => SdkConfig.put({ babacom: { admin_api_base_url: BASE_URL } }));
    afterEach(() => {
        SdkConfig.reset();
        vi.restoreAllMocks();
    });

    it("gives the admin service to a server admin", async () => {
        const isAdmin = vi.spyOn(SynapseAccountAdmin.prototype, "isAdmin").mockResolvedValue(true);
        const { result } = renderHook(() => useAccountAdmin(client));
        expect(result.current).toBeNull();
        await waitFor(() => expect(result.current).toBeInstanceOf(SynapseAccountAdmin));
        expect(isAdmin).toHaveBeenCalledTimes(1);
    });

    it("stays hidden for a user who is not a server admin", async () => {
        const isAdmin = vi.spyOn(SynapseAccountAdmin.prototype, "isAdmin").mockResolvedValue(false);
        const { result } = renderHook(() => useAccountAdmin(client));
        await waitFor(() => expect(isAdmin).toHaveBeenCalled());
        await Promise.resolve();
        expect(result.current).toBeNull();
    });

    it("stays hidden while the admin API cannot be reached", async () => {
        const isAdmin = vi
            .spyOn(SynapseAccountAdmin.prototype, "isAdmin")
            .mockRejectedValue(new AccountAdminError("unreachable", "tunnel closed"));
        const { result } = renderHook(() => useAccountAdmin(client));
        await waitFor(() => expect(isAdmin).toHaveBeenCalled());
        await Promise.resolve();
        expect(result.current).toBeNull();
    });

    it("never calls the admin API when the config names none", () => {
        SdkConfig.reset();
        const isAdmin = vi.spyOn(SynapseAccountAdmin.prototype, "isAdmin");
        const { result } = renderHook(() => useAccountAdmin(client));
        expect(result.current).toBeNull();
        expect(isAdmin).not.toHaveBeenCalled();
    });

    it("never calls the admin API without a signed-in client", () => {
        const isAdmin = vi.spyOn(SynapseAccountAdmin.prototype, "isAdmin");
        const { result } = renderHook(() => useAccountAdmin(undefined));
        expect(result.current).toBeNull();
        expect(isAdmin).not.toHaveBeenCalled();
    });
});
