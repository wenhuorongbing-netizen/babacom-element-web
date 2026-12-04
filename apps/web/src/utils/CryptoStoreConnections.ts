/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

/*
 * Stopping a client closes its Rust crypto machine, but the crypto store's IndexedDB connections stay open until
 * every Rust object that still refers to the store (a device, an identity, a verification request…) has been garbage
 * collected. Deleting the store on logout waits for those connections, so the keys could stay on disk for some time
 * after the user is shown as logged out, and stay there if the page is closed meanwhile.
 *
 * So remember the crypto store's connections as they are opened, and close them before the store is deleted.
 */

/** The Rust crypto store and its metadata database, whatever prefix the client uses. */
const CRYPTO_STORE_DATABASE = /::matrix-sdk-crypto(-meta)?$/;

const connections = new Set<IDBDatabase>();
const trackedFactories = new WeakSet<IDBFactory>();

/**
 * Starts remembering the crypto store connections opened through `factory`. Call before the crypto store is opened;
 * calling it again for the same factory does nothing.
 */
export function trackCryptoStoreConnections(factory: IDBFactory | undefined = globalThis.indexedDB): void {
    if (!factory || trackedFactories.has(factory)) return;
    trackedFactories.add(factory);

    const open = factory.open.bind(factory);
    factory.open = (...args: Parameters<IDBFactory["open"]>): IDBOpenDBRequest => {
        const request = open(...args);
        if (CRYPTO_STORE_DATABASE.test(args[0])) {
            request.addEventListener("success", () => {
                const db = request.result;
                connections.add(db);
                // Fired when the browser closes the connection itself
                db.addEventListener("close", () => connections.delete(db));
            });
        }
        return request;
    };
}

/**
 * Closes every crypto store connection remembered so far, so that the store can be deleted straight away.
 * Only call this once no client is running: a running client's crypto store would stop working.
 */
export function closeCryptoStoreConnections(): void {
    for (const db of connections) db.close();
    connections.clear();
}
