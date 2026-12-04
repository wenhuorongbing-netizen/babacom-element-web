/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

/*
 * Seshat, the search index for encrypted rooms, runs each operation on a thread of its own and then hands the result
 * back to the main process's JavaScript thread. If the app exits while an operation is still running, that hand-back
 * fails and Seshat aborts the whole process: Windows reports a crash on quit, and the index may be left mid-write.
 *
 * So before the app quits, it refuses new index operations, waits for the ones already started, and closes the index.
 */

/** Tracks the index operations in progress, so that the index can be closed once they have finished. */
export class SeshatOperations {
    private readonly pending = new Set<Promise<unknown>>();
    private closing?: Promise<void>;

    /** Whether closing has started: new operations must be refused from then on. */
    public get isClosing(): boolean {
        return this.closing !== undefined;
    }

    /** Remembers `operation` until it settles, and returns it. */
    public track<T>(operation: Promise<T>): Promise<T> {
        this.pending.add(operation);
        const forget = (): void => {
            this.pending.delete(operation);
        };
        operation.then(forget, forget);
        return operation;
    }

    /**
     * Waits for the operations in progress, whether they succeed or fail, then calls `closeIndex`.
     * Calling it again returns the same promise.
     */
    public close(closeIndex: () => Promise<void>): Promise<void> {
        this.closing ??= (async (): Promise<void> => {
            await Promise.allSettled(this.pending);
            await closeIndex();
        })();
        return this.closing;
    }
}

/**
 * Holds every quit of `app` until `beforeExit` has finished, or failed, or `timeoutMs` has passed, then quits.
 * The time limit keeps a stuck index from stopping the app from quitting.
 */
export function holdQuitUntil(
    app: Pick<Electron.App, "on" | "quit">,
    beforeExit: () => Promise<void>,
    timeoutMs: number,
): void {
    let state: "running" | "waiting" | "done" = "running";
    app.on("before-quit", (event) => {
        if (state === "done") return;
        event.preventDefault();
        if (state === "waiting") return;
        state = "waiting";

        let timer: ReturnType<typeof setTimeout> | undefined;
        const timeout = new Promise<void>((resolve) => {
            timer = setTimeout(() => {
                console.warn(`Quitting before the event index closed: still busy after ${timeoutMs} ms`);
                resolve();
            }, timeoutMs);
        });
        const finished = beforeExit().catch((e: unknown) => {
            console.error("Error closing the event index before quitting", e);
        });
        void Promise.race([finished, timeout]).then(() => {
            clearTimeout(timer);
            state = "done";
            app.quit();
        });
    });
}
