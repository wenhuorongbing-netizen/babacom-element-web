/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from "vitest";
import { type MatrixClient } from "matrix-js-sdk/src/matrix";

import { OwnProfileStore } from "../../../../stores/OwnProfileStore";
import { ownServerOwnerName } from "./CreateServerDialog";

function mockClient(userDisplayName?: string): MatrixClient {
    return {
        getSafeUserId: () => "@alice:beidi.games",
        getUser: () => (userDisplayName ? { displayName: userDisplayName } : null),
    } as unknown as MatrixClient;
}

describe("ownServerOwnerName", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("uses the profile display name", () => {
        vi.spyOn(OwnProfileStore.instance, "displayName", "get").mockReturnValue("Alice");
        expect(ownServerOwnerName(mockClient())).toBe("Alice");
    });

    it("falls back to the cached user's display name", () => {
        vi.spyOn(OwnProfileStore.instance, "displayName", "get").mockReturnValue(null);
        expect(ownServerOwnerName(mockClient("小爱"))).toBe("小爱");
    });

    it("uses the username, not the full account ID, before the profile has loaded", () => {
        vi.spyOn(OwnProfileStore.instance, "displayName", "get").mockReturnValue("@alice:beidi.games");
        expect(ownServerOwnerName(mockClient())).toBe("alice");
    });
});
