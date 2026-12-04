/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { ipcHandlers, send, mockStore, initEventIndex } = vi.hoisted(() => ({
    ipcHandlers: {} as Record<string, (...args: unknown[]) => unknown>,
    send: vi.fn(),
    mockStore: { getSecret: vi.fn(async () => "passphrase"), setSecret: vi.fn() },
    initEventIndex: vi.fn(),
}));

vi.mock("electron", () => ({
    app: { getPath: vi.fn(() => "/profile") },
    ipcMain: {
        on: vi.fn((channel: string, cb: (...a: unknown[]) => unknown) => {
            ipcHandlers[channel] = cb;
        }),
    },
}));
vi.mock("@matrix-org/seshat", () => ({
    Seshat: class {},
    SeshatRecovery: class {},
    ReindexError: class extends Error {},
}));
vi.mock("./store.js", () => ({ default: { instance: mockStore } }));
vi.mock("./seshat-index.js", () => ({ initEventIndex }));

/** A promise with its resolve function */
function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((res) => (resolve = res));
    return { promise, resolve };
}

/** Sends a call to the main process's Seshat handler, as the renderer does */
function call(id: string, name: string, args: unknown[] = []): void {
    ipcHandlers["seshat"]({}, { id, name, args });
}

/** The reply sent for the call `id` */
async function replyTo(id: string): Promise<{ reply?: unknown; error?: { message: string } }> {
    await vi.waitFor(() => expect(send).toHaveBeenCalledWith("seshatReply", expect.objectContaining({ id })));
    return send.mock.calls.find(([, reply]) => reply.id === id)![1];
}

describe("Seshat main-process handler", () => {
    let closeSeshat: () => Promise<void>;

    beforeEach(async () => {
        // Each test starts with a fresh handler: closing cannot be undone
        vi.resetModules();
        send.mockClear();
        (global as any).mainWindow = { webContents: { send } };
        ({ closeSeshat } = await import("./seshat.js"));
    });
    afterEach(() => {
        delete (global as any).mainWindow;
    });

    it("waits for the calls in progress before closing the index, then refuses new calls", async () => {
        const empty = deferred<boolean>();
        const index = { isEmpty: vi.fn(() => empty.promise), shutdown: vi.fn(async () => {}) };
        initEventIndex.mockResolvedValue({ eventIndex: index, wasRecreated: false });

        call("1", "initEventIndex", ["@alice:example.org", "DEVICE"]);
        expect(await replyTo("1")).toMatchObject({ reply: undefined });

        call("2", "isEventIndexEmpty");
        await vi.waitFor(() => expect(index.isEmpty).toHaveBeenCalled());
        const closed = closeSeshat();
        await new Promise((resolve) => setTimeout(resolve, 10));
        expect(index.shutdown).not.toHaveBeenCalled();

        empty.resolve(true);
        await closed;
        expect(await replyTo("2")).toMatchObject({ reply: true });
        expect(index.shutdown).toHaveBeenCalledTimes(1);

        call("3", "isEventIndexEmpty");
        expect((await replyTo("3")).error?.message).toMatch(/app is quitting/);
        expect(index.isEmpty).toHaveBeenCalledTimes(1);
    });

    it("closes without an index open", async () => {
        await closeSeshat();
        call("1", "supportsEventIndexing");
        expect((await replyTo("1")).error?.message).toMatch(/app is quitting/);
    });
});
