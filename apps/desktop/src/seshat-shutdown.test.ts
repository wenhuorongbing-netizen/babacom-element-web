/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import { EventEmitter } from "node:events";
import { afterEach, describe, expect, it, vi } from "vitest";

import { holdQuitUntil, SeshatOperations } from "./seshat-shutdown.js";

/** A promise with its resolve and reject functions */
function deferred<T = void>(): { promise: Promise<T>; resolve: (value: T) => void; reject: (e: unknown) => void } {
    let resolve!: (value: T) => void;
    let reject!: (e: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
}

describe("SeshatOperations", () => {
    it("closes the index only once the operations in progress have settled", async () => {
        const operations = new SeshatOperations();
        const search = deferred<string>();
        const commit = deferred();
        expect(await operations.track(Promise.resolve("done"))).toBe("done");
        operations.track(search.promise);
        operations.track(commit.promise).catch(() => {});
        const closeIndex = vi.fn().mockResolvedValue(undefined);

        expect(operations.isClosing).toBe(false);
        const closed = operations.close(closeIndex);
        expect(operations.isClosing).toBe(true);
        await Promise.resolve();
        expect(closeIndex).not.toHaveBeenCalled();

        search.resolve("results");
        await Promise.resolve();
        expect(closeIndex).not.toHaveBeenCalled();

        // A failed operation does not stop the index from closing
        commit.reject(new Error("commit failed"));
        await closed;
        expect(closeIndex).toHaveBeenCalledTimes(1);
    });

    it("closes straight away when nothing is in progress, and only once", async () => {
        const operations = new SeshatOperations();
        const closeIndex = vi.fn().mockResolvedValue(undefined);

        const first = operations.close(closeIndex);
        expect(operations.close(closeIndex)).toBe(first);
        await first;
        expect(closeIndex).toHaveBeenCalledTimes(1);
    });
});

describe("holdQuitUntil", () => {
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    /** An app whose quit() emits before-quit and records whether the quit went ahead */
    function fakeApp(): { app: EventEmitter & { quit: () => void }; quitsCompleted: () => number } {
        let completed = 0;
        const app = Object.assign(new EventEmitter(), {
            quit: (): void => {
                let prevented = false;
                app.emit("before-quit", { preventDefault: () => (prevented = true) });
                if (!prevented) completed++;
            },
        });
        return { app, quitsCompleted: () => completed };
    }

    it("quits once the clean-up has finished, and only runs it once", async () => {
        const { app, quitsCompleted } = fakeApp();
        const cleanUp = deferred();
        const beforeExit = vi.fn(() => cleanUp.promise);
        holdQuitUntil(app as unknown as Electron.App, beforeExit, 5000);

        app.quit();
        app.quit(); // asked again while waiting
        expect(quitsCompleted()).toBe(0);
        expect(beforeExit).toHaveBeenCalledTimes(1);

        cleanUp.resolve();
        await vi.waitFor(() => expect(quitsCompleted()).toBe(1));
        expect(beforeExit).toHaveBeenCalledTimes(1);
    });

    it("still quits when the clean-up fails", async () => {
        const { app, quitsCompleted } = fakeApp();
        vi.spyOn(console, "error").mockImplementation(() => {});
        holdQuitUntil(app as unknown as Electron.App, () => Promise.reject(new Error("shutdown failed")), 5000);

        app.quit();
        await vi.waitFor(() => expect(quitsCompleted()).toBe(1));
        expect(console.error).toHaveBeenCalled();
    });

    it("quits after the time limit when the clean-up never finishes", async () => {
        vi.useFakeTimers();
        const { app, quitsCompleted } = fakeApp();
        vi.spyOn(console, "warn").mockImplementation(() => {});
        holdQuitUntil(app as unknown as Electron.App, () => new Promise(() => {}), 5000);

        app.quit();
        await vi.advanceTimersByTimeAsync(4999);
        expect(quitsCompleted()).toBe(0);
        await vi.advanceTimersByTimeAsync(1);
        expect(quitsCompleted()).toBe(1);
        expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("still busy after 5000 ms"));
    });
});
