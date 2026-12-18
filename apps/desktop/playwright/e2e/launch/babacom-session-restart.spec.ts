/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import { _electron as electron, type ElectronApplication, type Page } from "@playwright/test";
import childProcess from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { test, expect } from "../../element-desktop-test.js";
import { SynapseContainer } from "../../../../web/playwright/testcontainers/synapse.js";

declare global {
    interface Window {
        // Element's client, which the desktop tests have no types for
        mxMatrixClientPeg?: { get(): any };
    }
}

/**
 * The packaged BabaCom app keeps its account, device and encryption keys across a restart, and keeps the access token
 * and password out of its logs and, on disk, out of plaintext.
 *
 * Needs ELEMENT_DESKTOP_EXECUTABLE pointing at a packaged BabaCom build, and BABACOM_DESKTOP_SYNAPSE=1 with a Docker
 * engine that runs Linux containers (so not on GitHub's Windows runners).
 */

const babacomConfigPath = fileURLToPath(import.meta.resolve("../../../../web/config.babacom.json"));
const PASSWORD = "correct horse battery staple";

interface Session {
    userId: string;
    deviceId: string;
    accessToken: string;
    ed25519: string;
}

interface Run {
    app: ElectronApplication;
    page: Page;
    /** Main-process stdout and stderr, and the renderer's console */
    log: string[];
}

async function launch(profileDir: string, configPath: string): Promise<Run> {
    const executablePath = process.env.ELEMENT_DESKTOP_EXECUTABLE!;
    const log: string[] = [];

    // Playwright reads the app's output as soon as it starts, so listeners added once launch() returns miss the
    // start-up. Record the output from the moment Playwright spawns the app instead.
    const spawn = childProcess.spawn;
    // The overloads of spawn cannot be forwarded with their types
    childProcess.spawn = ((command: string, ...rest: any[]) => {
        const child = (spawn as any)(command, ...rest) as childProcess.ChildProcess;
        // On Windows the command is the whole quoted command line
        if (command === executablePath || command.startsWith(`"${executablePath}"`)) {
            child.stdout?.on("data", (chunk: Buffer) => log.push(chunk.toString()));
            child.stderr?.on("data", (chunk: Buffer) => log.push(chunk.toString()));
        }
        return child;
    }) as typeof spawn;
    let app: ElectronApplication;
    try {
        app = await electron.launch({
            executablePath,
            args: ["--profile-dir", profileDir, "--babacom-isolated-candidate", "--no-update"],
            env: { ...process.env, ELEMENT_DESKTOP_CONFIG_JSON: configPath },
        });
    } finally {
        childProcess.spawn = spawn;
    }
    const page = await app.firstWindow();
    page.on("console", (message) => log.push(message.text()));
    await page.locator("#matrixchat").waitFor();
    return { app, page, log };
}

async function quit(run: Run): Promise<void> {
    const process = run.app.process();
    await run.app.close();
    if (process.exitCode !== 0) {
        const logPath = test.info().outputPath("app-log.txt");
        fs.writeFileSync(logPath, run.log.join("\n"));
        await test.info().attach("app log", { path: logPath, contentType: "text/plain" });
    }
    expect(process.exitCode).toBe(0);
}

/** The signed-in session, or null while signed out or still starting */
async function currentSession(page: Page): Promise<Session | null> {
    return page.evaluate(async () => {
        const cli = window.mxMatrixClientPeg?.get();
        const crypto = cli?.getCrypto();
        if (!cli?.isInitialSyncComplete() || !crypto) return null;
        return {
            userId: cli.getSafeUserId(),
            deviceId: cli.getDeviceId()!,
            accessToken: cli.getAccessToken()!,
            ed25519: (await crypto.getOwnDeviceKeys()).ed25519,
        };
    });
}

/** Whether the event has been decrypted to `body` */
async function decryptedBody(page: Page, roomId: string, eventId: string): Promise<string | null> {
    return page.evaluate(
        ([roomId, eventId]) => {
            const event = window.mxMatrixClientPeg!.get()?.getRoom(roomId)?.findEventById(eventId);
            if (!event?.isEncrypted() || event.isDecryptionFailure()) return null;
            return event.getContent().body ?? null;
        },
        [roomId, eventId],
    );
}

/** The profile's files that contain `secret`, with their paths relative to the profile */
function filesContaining(dir: string, secret: string): string[] {
    const needle = Buffer.from(secret);
    return fs
        .readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => path.join(entry.parentPath, entry.name))
        .filter((file) => fs.readFileSync(file).includes(needle))
        .map((file) => path.relative(dir, file));
}

test.describe("BabaCom desktop session across a restart", () => {
    test.skip(
        !process.env.ELEMENT_DESKTOP_EXECUTABLE || process.env.BABACOM_DESKTOP_SYNAPSE !== "1",
        "Runs against a packaged BabaCom build with a local Synapse only",
    );
    test.setTimeout(240_000);

    let homeserver: Awaited<ReturnType<SynapseContainer["start"]>>;
    let workDir: string;

    test.beforeAll(async () => {
        test.setTimeout(240_000);
        homeserver = await new SynapseContainer().start();
    });
    test.afterAll(async () => {
        await homeserver?.stop();
    });
    test.beforeEach(() => {
        workDir = fs.mkdtempSync(path.join(os.tmpdir(), "babacom-session-restart-"));
    });
    test.afterEach(() => {
        // Windows may still hold profile files briefly after the app exits
        fs.rmSync(workDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
    });

    test("keeps the device and its keys, and no secret reaches the log", async ({ request }) => {
        homeserver.setRequest(request);
        const profileDir = path.join(workDir, "profile");
        const configPath = path.join(workDir, "config.json");
        const babacom = JSON.parse(fs.readFileSync(babacomConfigPath, "utf8"));
        fs.writeFileSync(
            configPath,
            JSON.stringify({
                default_server_config: { "m.homeserver": { base_url: homeserver.baseUrl } },
                // The packaged defaults plus a fixed language, as the labels below are English
                setting_defaults: { ...babacom.setting_defaults, language: "en" },
            }),
        );
        const alice = await homeserver.registerUser("alice", PASSWORD, "Alice");

        // First run: sign in through the UI, then send an encrypted message
        const first = await launch(profileDir, configPath);
        await first.page.evaluate(() => (window.location.hash = "#/login"));
        await first.page.getByRole("textbox", { name: "Username" }).fill("alice");
        await first.page.getByPlaceholder("Password").fill(PASSWORD);
        await first.page.getByRole("button", { name: "Sign in" }).click();
        await expect(first.page.getByRole("heading", { name: "Welcome Alice" })).toBeVisible({ timeout: 60_000 });
        await expect.poll(() => currentSession(first.page), { timeout: 30_000 }).not.toBeNull();
        const before = (await currentSession(first.page))!;
        expect(before.userId).toBe(alice.userId);

        const message = `kept across a restart ${Date.now()}`;
        const { roomId, eventId } = await first.page.evaluate(async (message) => {
            const cli = window.mxMatrixClientPeg!.get()!;
            const { room_id: roomId } = await cli.createRoom({
                name: "Restart",
                initial_state: [
                    {
                        type: "m.room.encryption",
                        state_key: "",
                        content: { algorithm: "m.megolm.v1.aes-sha2" },
                    },
                ],
            });
            while (!cli.getRoom(roomId) || !(await cli.getCrypto()!.isEncryptionEnabledInRoom(roomId))) {
                await new Promise((resolve) => setTimeout(resolve, 100));
            }
            const { event_id: eventId } = await cli.sendTextMessage(roomId, message);
            return { roomId, eventId };
        }, message);
        await expect.poll(() => decryptedBody(first.page, roomId, eventId)).toBe(message);
        await quit(first);

        // On Windows the stored secrets are encrypted with the system key store (DPAPI)
        const store = JSON.parse(fs.readFileSync(path.join(profileDir, "electron-config.json"), "utf8"));
        if (process.platform === "win32") expect(store.safeStorageBackend).toBe("system");

        // Second run: signed in as the same device with the same keys, and the message still decrypts
        const second = await launch(profileDir, configPath);
        await expect.poll(() => currentSession(second.page), { timeout: 60_000 }).toEqual(before);
        // BabaCom opens signed-out visitors on the sign-in page rather than the welcome page; both use AuthPage.
        await expect(second.page.locator(".mx_AuthPage")).toHaveCount(0);
        await expect.poll(() => decryptedBody(second.page, roomId, eventId), { timeout: 30_000 }).toBe(message);
        const whoami = await second.page.evaluate(() => window.mxMatrixClientPeg!.get()!.whoami());
        expect(whoami.device_id).toBe(before.deviceId);
        await quit(second);

        // No secret in either run's main-process output or renderer console, nor in plaintext in the profile
        const log = [...first.log, ...second.log].join("\n");
        // The main process's output was captured from its start
        expect(log).toContain("Loading app config");
        expect(log).toContain("Auto update disabled via command line flag");
        for (const [name, secret] of Object.entries({ accessToken: before.accessToken, password: PASSWORD })) {
            expect(log.includes(secret), `${name} in the log`).toBe(false);
            expect(filesContaining(profileDir, secret), `${name} in the profile`).toEqual([]);
        }
    });
});
