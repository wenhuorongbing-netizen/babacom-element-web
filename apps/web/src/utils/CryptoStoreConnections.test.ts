/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import { describe, expect, it, vi } from "vitest";

import { closeCryptoStoreConnections, trackCryptoStoreConnections } from "./CryptoStoreConnections";

/** An IndexedDB factory whose `open` requests succeed straight away with a fake connection. */
function fakeFactory(): { factory: IDBFactory; opened: Map<string, IDBDatabase>; open: ReturnType<typeof vi.fn> } {
    const opened = new Map<string, IDBDatabase>();
    const open = vi.fn((name: string) => {
        const db = Object.assign(new EventTarget(), { name, close: vi.fn() }) as unknown as IDBDatabase;
        opened.set(name, db);
        const request = Object.assign(new EventTarget(), { result: db }) as unknown as IDBOpenDBRequest;
        queueMicrotask(() => request.dispatchEvent(new Event("success")));
        return request;
    });
    return { factory: { open } as unknown as IDBFactory, opened, open };
}

async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 0));
}

describe("CryptoStoreConnections", () => {
    it("closes the crypto store's connections and leaves other databases open", async () => {
        const { factory, opened } = fakeFactory();
        trackCryptoStoreConnections(factory);

        factory.open("matrix-js-sdk::matrix-sdk-crypto", 1);
        factory.open("matrix-js-sdk::matrix-sdk-crypto-meta");
        factory.open("matrix-js-sdk:riot-web-sync");
        await settle();

        closeCryptoStoreConnections();
        expect(opened.get("matrix-js-sdk::matrix-sdk-crypto")!.close).toHaveBeenCalledTimes(1);
        expect(opened.get("matrix-js-sdk::matrix-sdk-crypto-meta")!.close).toHaveBeenCalledTimes(1);
        expect(opened.get("matrix-js-sdk:riot-web-sync")!.close).not.toHaveBeenCalled();

        // Already closed: a second logout does not close them again
        closeCryptoStoreConnections();
        expect(opened.get("matrix-js-sdk::matrix-sdk-crypto")!.close).toHaveBeenCalledTimes(1);
    });

    it("passes the arguments through, with or without a version", () => {
        const { factory, open } = fakeFactory();
        trackCryptoStoreConnections(factory);

        factory.open("matrix-js-sdk::matrix-sdk-crypto");
        factory.open("matrix-js-sdk::matrix-sdk-crypto", 3);
        expect(open.mock.calls).toEqual([
            ["matrix-js-sdk::matrix-sdk-crypto"],
            ["matrix-js-sdk::matrix-sdk-crypto", 3],
        ]);
    });

    it("tracks each factory once", async () => {
        const { factory, opened } = fakeFactory();
        trackCryptoStoreConnections(factory);
        const tracked = factory.open;
        trackCryptoStoreConnections(factory);
        expect(factory.open).toBe(tracked);

        factory.open("matrix-js-sdk::matrix-sdk-crypto");
        await settle();
        closeCryptoStoreConnections();
        expect(opened.get("matrix-js-sdk::matrix-sdk-crypto")!.close).toHaveBeenCalledTimes(1);
    });

    it("forgets a connection the browser closed itself", async () => {
        const { factory, opened } = fakeFactory();
        trackCryptoStoreConnections(factory);

        factory.open("matrix-js-sdk::matrix-sdk-crypto");
        await settle();
        const db = opened.get("matrix-js-sdk::matrix-sdk-crypto")!;
        db.dispatchEvent(new Event("close"));

        closeCryptoStoreConnections();
        expect(db.close).not.toHaveBeenCalled();
    });
});
