/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

// @vitest-environment node

import { afterEach, describe, expect, it, vi } from "vitest";

import { generateTemporaryPassword, TEMPORARY_PASSWORD_ALPHABET, TEMPORARY_PASSWORD_LENGTH } from "./temporaryPassword";

describe("generateTemporaryPassword", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("leaves out characters that are easy to mix up", () => {
        for (const c of "0O1lIio") expect(TEMPORARY_PASSWORD_ALPHABET).not.toContain(c);
    });

    it("makes 16 characters from the alphabet with an upper-case letter, a lower-case letter and a digit", () => {
        for (let i = 0; i < 200; i++) {
            const password = generateTemporaryPassword();
            expect(password).toHaveLength(TEMPORARY_PASSWORD_LENGTH);
            expect([...password].every((c) => TEMPORARY_PASSWORD_ALPHABET.includes(c))).toBe(true);
            expect(password).toMatch(/[A-Z]/);
            expect(password).toMatch(/[a-z]/);
            expect(password).toMatch(/[2-9]/);
        }
    });

    it("uses crypto.getRandomValues", () => {
        const spy = vi.spyOn(crypto, "getRandomValues");
        generateTemporaryPassword();
        expect(spy).toHaveBeenCalled();
    });

    it("skips biased random bytes and retries a password missing a kind of character", () => {
        // Fill 1: every byte is too large to use without bias. Fill 2: only "A", so the password lacks a lower-case
        // letter and a digit and is made again. After that: "A", "g", "9" in turn.
        const fills = [255, 0];
        vi.spyOn(crypto, "getRandomValues").mockImplementation(<T extends ArrayBufferView | null>(array: T): T => {
            const bytes = array as unknown as Uint8Array;
            const fill = fills.shift();
            for (let i = 0; i < bytes.length; i++) {
                bytes[i] = fill ?? [0, 30, TEMPORARY_PASSWORD_ALPHABET.length - 1][i % 3];
            }
            return array;
        });
        expect(generateTemporaryPassword()).toBe("Ag9Ag9Ag9Ag9Ag9A");
    });
});
