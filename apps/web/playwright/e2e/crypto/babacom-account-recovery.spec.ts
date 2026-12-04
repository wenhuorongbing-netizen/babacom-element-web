/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import { type Page } from "@playwright/test";

import { test, expect } from "../../element-web-test";
import { type ElementAppPage } from "../../pages/ElementAppPage";
import { createRoom, logIntoElement, logOutOfElement, verifyAfterLogin } from "./utils";

/**
 * BabaCom M09: accounts, devices and key recovery on BabaCom's build.
 *
 * Every test signs in through the login form rather than the `user` fixture. That fixture writes a plaintext
 * access token into localStorage before every page load, which would hide whether the session really persists
 * across a reload and whether logout really removes it.
 */

/** The databases that hold the session's keys and synced data in the browser. */
const SESSION_DATABASES = ["matrix-js-sdk::matrix-sdk-crypto", "matrix-js-sdk:riot-web-sync"];

interface Session {
    userId: string;
    deviceId: string;
    accessToken: string;
    ed25519: string;
}

/** Reads the running client's session. Reads the peg each time, as the client is replaced on sign-in. */
async function currentSession(page: Page): Promise<Session> {
    return page.evaluate(async () => {
        const cli = window.mxMatrixClientPeg.get()!;
        const keys = await cli.getCrypto()!.getOwnDeviceKeys();
        return {
            userId: cli.getSafeUserId(),
            deviceId: cli.getDeviceId()!,
            accessToken: cli.getAccessToken()!,
            ed25519: keys.ed25519,
        };
    });
}

async function signIn(page: Page, credentials: Parameters<typeof logIntoElement>[1]): Promise<void> {
    await logIntoElement(page, credentials);
    await expect(page.getByRole("heading", { name: `Welcome ${credentials.displayName}` })).toBeVisible({
        timeout: 30_000,
    });
}

/**
 * Turns on key storage and sets up recovery from the Encryption settings, returning the recovery key.
 * Like `enableKeyBackup` in ./utils, but without test IDs: the shipped build strips them.
 */
async function turnOnKeyStorage(app: ElementAppPage): Promise<string> {
    const encryptionTab = await app.settings.openUserSettings("Encryption");
    const keyStorage = encryptionTab.getByRole("switch", { name: "Allow key storage" });
    if (!(await keyStorage.isChecked())) await keyStorage.click();

    await encryptionTab.getByRole("button", { name: "Get recovery key" }).click();
    await encryptionTab.getByRole("button", { name: "Continue" }).click();
    const recoveryKey = await encryptionTab.locator(".mx_KeyPanel_key").innerText();
    await encryptionTab.getByRole("button", { name: "Continue" }).click();
    await encryptionTab.getByRole("textbox").fill(recoveryKey);
    await encryptionTab.getByRole("button", { name: "Finish set up" }).click();
    await expect(encryptionTab.getByRole("button", { name: "Change recovery key" })).toBeVisible();
    await app.settings.closeDialog();
    return recoveryKey;
}

async function createEncryptedRoomWithMessage(page: Page, name: string, message: string): Promise<string> {
    await createRoom(page, name, true);
    const composer = page.getByRole("textbox", { name: "Send a message…" });
    await composer.fill(message);
    await composer.press("Enter");
    // Sent, not just queued: the server has given it an event ID.
    const tile = page.locator(".mx_EventTile", { hasText: message });
    await expect(tile).toHaveAttribute("data-event-id", /^\$/, { timeout: 15_000 });
    return decodeURIComponent(new URL(page.url()).hash.replace("#/room/", ""));
}

/** Opens a room from the room list and checks that the message decrypts. */
async function expectDecrypted(page: Page, roomName: string, message: string): Promise<void> {
    await page
        .getByTestId("room-list")
        .getByRole("option", { name: `Open room ${roomName}` })
        .click();
    await expect(page.getByRole("heading", { name: roomName, level: 1 })).toBeVisible();
    await expect(page.locator(".mx_EventTile").getByText(message)).toBeVisible({ timeout: 30_000 });
}

/** Waits until the server-side key backup holds the keys for the given room. */
async function waitForRoomKeysInBackup(page: Page, roomId: string): Promise<void> {
    await expect
        .poll(
            () =>
                page.evaluate(async (roomId) => {
                    const cli = window.mxMatrixClientPeg.get()!;
                    const version = await cli.getCrypto()!.getActiveSessionBackupVersion();
                    if (!version) return false;
                    const backup = await cli.http.authedRequest<{ rooms: Record<string, unknown> }>(
                        window.matrixcs.Method.Get,
                        "/room_keys/keys",
                        { version },
                        undefined,
                        { prefix: "/_matrix/client/v3" },
                    );
                    return roomId in backup.rooms;
                }, roomId),
            { timeout: 30_000 },
        )
        .toBe(true);
}

test.describe("BabaCom accounts and key recovery", () => {
    test.use({ displayName: "Alice" });
    test.skip(({ homeserverType }) => homeserverType !== "synapse", "Uses Synapse's key backup");

    test(
        "one device keeps its keys across reloads, extra tabs and leaving rooms",
        { tag: ["@no-firefox", "@no-webkit"] },
        async ({ page, app, context, credentials }) => {
            test.setTimeout(120_000);
            await signIn(page, credentials);
            const before = await currentSession(page);

            await createEncryptedRoomWithMessage(page, "Kept room", "kept after reload");
            await createEncryptedRoomWithMessage(page, "Left room", "in a room we leave");

            // A reload restores the same device, with the keys it had: our own encrypted messages still decrypt.
            await page.reload();
            await expectDecrypted(page, "Kept room", "kept after reload");
            expect(await currentSession(page)).toEqual(before);

            // A second tab does not start a second client on the same stores.
            const secondTab = await context.newPage();
            await secondTab.goto("/");
            await expect(secondTab.getByText(/is open in another window/)).toBeVisible({ timeout: 30_000 });
            await secondTab.close();

            // Leaving a room does not sign out or reset the device.
            await expectDecrypted(page, "Left room", "in a room we leave");
            await app.toggleRoomInfoPanel();
            await page.getByRole("menuitem", { name: "Leave room" }).click();
            await page.getByRole("button", { name: "Leave" }).click();
            await expect(
                page.getByTestId("room-list").getByRole("option", { name: "Open room Left room" }),
            ).toHaveCount(0);

            await page.reload();
            await expectDecrypted(page, "Kept room", "kept after reload");
            expect(await currentSession(page)).toEqual(before);
        },
    );

    test(
        "a new device recovers history with the recovery key, and logout leaves no secrets behind",
        { tag: ["@no-firefox", "@no-webkit"] },
        async ({ page, app, credentials }) => {
            test.setTimeout(180_000);

            // Everything the page logs, and every URL it loads, for the secrets check at the end.
            const consoleLines: string[] = [];
            const urls: string[] = [];
            page.on("console", (msg) => consoleLines.push(msg.text()));
            page.on("request", (request) => urls.push(request.url()));
            page.on("framenavigated", (frame) => urls.push(frame.url()));

            // First device: turn on key storage, then write encrypted history.
            await signIn(page, credentials);
            const recoveryKey = await turnOnKeyStorage(app);
            const roomId = await createEncryptedRoomWithMessage(page, "History room", "sent from the first device");
            await waitForRoomKeysInBackup(page, roomId);
            const first = await currentSession(page);

            // Keep a Rust object that refers to the crypto store alive across logout. Until it is garbage collected
            // it holds the store's IndexedDB connection open, which used to delay deleting the store.
            await page.evaluate(async () => {
                // olmMachine is internal to the SDK; this only holds on to one of its objects.
                const machine = (window.mxMatrixClientPeg.get()!.getCrypto() as any).olmMachine;
                (window as any).babacomKeptIdentity = await machine.getIdentity(machine.userId);
            });

            // Logout ends the session on the server and removes its secrets from the browser.
            await logOutOfElement(page);
            const oldToken = await page.request.get(
                `${credentials.homeserverBaseUrl}/_matrix/client/v3/account/whoami`,
                { headers: { Authorization: `Bearer ${first.accessToken}` }, failOnStatusCode: false },
            );
            expect(oldToken.status()).toBe(401);

            // Element shows the welcome page before it has finished clearing storage, so wait for the clean-up.
            const leftBehind = (): Promise<unknown> =>
                page.evaluate(async (sessionDatabases) => {
                    const accountStore = await new Promise<number>((resolve, reject) => {
                        const open = indexedDB.open("matrix-react-sdk");
                        open.onerror = () => reject(open.error);
                        open.onsuccess = () => {
                            const db = open.result;
                            if (!db.objectStoreNames.contains("account")) {
                                db.close();
                                return resolve(0);
                            }
                            const count = db.transaction("account").objectStore("account").count();
                            count.onsuccess = () => {
                                db.close();
                                resolve(count.result);
                            };
                            count.onerror = () => reject(count.error);
                        };
                    });
                    const databases = (await indexedDB.databases()).map((db) => db.name!);
                    return {
                        localStorage: Object.keys(localStorage).filter((key) =>
                            /access_token|refresh_token|pickle|device_id|user_id/.test(key),
                        ),
                        sessionStorage: sessionStorage.length,
                        accountStore,
                        sessionDatabases: databases.filter((name) => sessionDatabases.includes(name)),
                    };
                }, SESSION_DATABASES);
            // Logout closes the crypto store's connections before deleting it, so the deletion is never blocked
            const loggedOutAt = Date.now();
            await expect
                .poll(leftBehind, { timeout: 10_000 })
                .toEqual({ localStorage: [], sessionStorage: 0, accountStore: 0, sessionDatabases: [] });
            console.log(`Logout clean-up finished ${Date.now() - loggedOutAt} ms after the welcome page`);
            expect(consoleLines.filter((line) => line.includes("cannot yet remove IndexedDB"))).toEqual([]);

            // A new device: verify it with the recovery key, and the old history decrypts from the key backup.
            await logIntoElement(page, credentials);
            await verifyAfterLogin(page, recoveryKey);
            const second = await currentSession(page);
            expect(second.deviceId).not.toBe(first.deviceId);
            await expectDecrypted(page, "History room", "sent from the first device");

            // No session secret reached a URL, the console or the page.
            const secrets = {
                "first access token": first.accessToken,
                "second access token": second.accessToken,
                "recovery key": recoveryKey,
                "recovery key without spaces": recoveryKey.replace(/\s/g, ""),
            };
            const html = await page.content();
            for (const [name, secret] of Object.entries(secrets)) {
                expect(
                    urls.filter((url) => url.includes(secret)),
                    `${name} in a URL`,
                ).toEqual([]);
                expect(
                    consoleLines.filter((line) => line.includes(secret)),
                    `${name} in the console`,
                ).toEqual([]);
                expect(html.includes(secret), `${name} in the page`).toBe(false);
            }
        },
    );
});
