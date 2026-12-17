/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // no I, O
const LOWER = "abcdefghjkmnpqrstuvwxyz"; // no i, l, o
const DIGITS = "23456789"; // no 0, 1

/** The characters a temporary password is made of: letters and digits that are hard to mistake for one another. */
export const TEMPORARY_PASSWORD_ALPHABET = UPPER + LOWER + DIGITS;

/** How many characters a temporary password has. */
export const TEMPORARY_PASSWORD_LENGTH = 16;

// Random bytes at or above this value are skipped, so every character of the alphabet is equally likely.
const BYTE_LIMIT = Math.floor(256 / TEMPORARY_PASSWORD_ALPHABET.length) * TEMPORARY_PASSWORD_ALPHABET.length;

function randomCharacters(length: number): string {
    let result = "";
    const bytes = new Uint8Array(length * 2);
    while (result.length < length) {
        crypto.getRandomValues(bytes);
        for (const byte of bytes) {
            if (byte >= BYTE_LIMIT) continue;
            result += TEMPORARY_PASSWORD_ALPHABET[byte % TEMPORARY_PASSWORD_ALPHABET.length];
            if (result.length === length) break;
        }
    }
    return result;
}

function hasEveryCharacterKind(password: string): boolean {
    return [UPPER, LOWER, DIGITS].every((kind) => [...password].some((c) => kind.includes(c)));
}

/**
 * Makes a random temporary password for an admin password reset.
 *
 * It always has an upper-case letter, a lower-case letter and a digit, so a server password policy that asks for
 * them accepts it. The password is only returned: never store or log it.
 */
export function generateTemporaryPassword(): string {
    let password: string;
    do {
        password = randomCharacters(TEMPORARY_PASSWORD_LENGTH);
    } while (!hasEveryCharacterKind(password));
    return password;
}
