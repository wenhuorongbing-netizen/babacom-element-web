/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

// @vitest-environment happy-dom

import { describe, expect, it, vi, type Mocked } from "vitest";

import { AccountAdminViewModel } from "./AccountAdminViewModel";
import { type AccountAdmin, type AccountUser } from "../../babacom/admin/AccountAdmin";
import { AccountAdminError } from "../../babacom/admin/AccountAdminError";

const SELF = "@ez-gamer:example.org";

const users: AccountUser[] = [
    { id: SELF, displayName: "Jack", isAdmin: true, deactivated: false },
    { id: "@alice:example.org", displayName: "Alice", isAdmin: false, deactivated: false },
    { id: "@bob:example.org", displayName: null, isAdmin: false, deactivated: false },
];

function createAdmin(overrides: Partial<AccountAdmin> = {}): Mocked<AccountAdmin> {
    return {
        isAdmin: vi.fn().mockResolvedValue(true),
        listUsers: vi.fn().mockResolvedValue(users),
        resetPassword: vi.fn().mockResolvedValue("Kp7xQm2RtW9vHn4Z"),
        deactivateUser: vi.fn().mockResolvedValue(undefined),
        ...overrides,
    } as Mocked<AccountAdmin>;
}

/** Lets the view model's pending promises settle. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

async function createViewModel(
    admin: AccountAdmin = createAdmin(),
    copy: (text: string) => Promise<boolean> = vi.fn().mockResolvedValue(true),
): Promise<AccountAdminViewModel> {
    const vm = new AccountAdminViewModel({ admin, ownUserId: SELF, copy });
    await settle();
    return vm;
}

describe("AccountAdminViewModel", () => {
    it("loads accounts, marking the admin's own row", async () => {
        const vm = new AccountAdminViewModel({ admin: createAdmin(), ownUserId: SELF });
        expect(vm.getSnapshot().loading).toBe(true);
        await settle();

        const snapshot = vm.getSnapshot();
        expect(snapshot.loading).toBe(false);
        expect(snapshot.error).toBeNull();
        expect(snapshot.users.map((u) => [u.id, u.isSelf])).toEqual([
            [SELF, true],
            ["@alice:example.org", false],
            ["@bob:example.org", false],
        ]);
    });

    it.each([
        [new AccountAdminError("unreachable", "tunnel closed"), { reason: "unreachable" }],
        [new AccountAdminError("notAdmin", "no"), { reason: "notAdmin" }],
        [new AccountAdminError("rejected", "Bad value"), { reason: "rejected", detail: "Bad value" }],
        [new Error("anything else"), { reason: "unreachable" }],
    ])("shows a failed load (%s) and loads again on refresh", async (error, shown) => {
        const admin = createAdmin({ listUsers: vi.fn().mockRejectedValueOnce(error).mockResolvedValue(users) });
        const vm = await createViewModel(admin);
        expect(vm.getSnapshot()).toMatchObject({ loading: false, error: shown });

        vm.refresh();
        await settle();
        expect(vm.getSnapshot().error).toBeNull();
        expect(vm.getSnapshot().users).toHaveLength(3);
    });

    describe("resetting a password", () => {
        it("shows the temporary password once, named after the account", async () => {
            const admin = createAdmin();
            const copy = vi.fn().mockResolvedValue(true);
            const vm = await createViewModel(admin, copy);

            vm.resetPassword("@alice:example.org");
            expect(vm.getSnapshot().busyId).toBe("@alice:example.org");
            await settle();
            expect(admin.resetPassword).toHaveBeenCalledWith("@alice:example.org");
            expect(vm.getSnapshot().temporaryPassword).toEqual({
                userId: "@alice:example.org",
                userName: "Alice",
                password: "Kp7xQm2RtW9vHn4Z",
            });

            vm.copyTemporaryPassword();
            await settle();
            expect(copy).toHaveBeenCalledWith("Kp7xQm2RtW9vHn4Z");
            expect(vm.getSnapshot().notice).toBe("passwordCopied");

            vm.dismissTemporaryPassword();
            expect(vm.getSnapshot().temporaryPassword).toBeNull();
            vm.copyTemporaryPassword();
            expect(copy).toHaveBeenCalledTimes(1);
        });

        it("names an account without a display name by its user ID", async () => {
            const vm = await createViewModel();
            vm.resetPassword("@bob:example.org");
            await settle();
            expect(vm.getSnapshot().temporaryPassword?.userName).toBe("@bob:example.org");
        });

        it("never resets the admin's own password from here", async () => {
            const admin = createAdmin();
            const vm = await createViewModel(admin);
            vm.resetPassword(SELF);
            expect(admin.resetPassword).not.toHaveBeenCalled();
        });

        it("runs one action at a time", async () => {
            const admin = createAdmin();
            const vm = await createViewModel(admin);
            vm.resetPassword("@alice:example.org");
            vm.resetPassword("@bob:example.org");
            vm.askDeactivate("@bob:example.org");
            vm.confirmDeactivate();
            await settle();
            expect(admin.resetPassword).toHaveBeenCalledTimes(1);
            expect(admin.deactivateUser).not.toHaveBeenCalled();
        });

        it("shows why resetting failed", async () => {
            const admin = createAdmin({
                resetPassword: vi.fn().mockRejectedValue(new AccountAdminError("notAdmin", "")),
            });
            const vm = await createViewModel(admin);
            vm.resetPassword("@alice:example.org");
            await settle();
            expect(vm.getSnapshot()).toMatchObject({
                busyId: null,
                temporaryPassword: null,
                error: { reason: "notAdmin" },
            });
        });
    });

    describe("deactivating an account", () => {
        it("asks first, and does nothing when cancelled", async () => {
            const admin = createAdmin();
            const vm = await createViewModel(admin);
            vm.askDeactivate("@alice:example.org");
            expect(vm.getSnapshot().confirmDeactivate).toEqual({ userId: "@alice:example.org", userName: "Alice" });
            vm.cancelDeactivate();
            expect(vm.getSnapshot().confirmDeactivate).toBeNull();
            vm.confirmDeactivate();
            expect(admin.deactivateUser).not.toHaveBeenCalled();
        });

        it("deactivates after confirming and marks the account", async () => {
            const admin = createAdmin();
            const vm = await createViewModel(admin);
            vm.askDeactivate("@alice:example.org");
            vm.confirmDeactivate();
            await settle();

            expect(admin.deactivateUser).toHaveBeenCalledWith("@alice:example.org");
            expect(vm.getSnapshot()).toMatchObject({
                busyId: null,
                confirmDeactivate: null,
                notice: "userDeactivated",
            });
            expect(vm.getSnapshot().users.find((u) => u.id === "@alice:example.org")?.deactivated).toBe(true);
        });

        it("keeps asking when deactivating fails", async () => {
            const admin = createAdmin({
                deactivateUser: vi.fn().mockRejectedValue(new AccountAdminError("unreachable", "")),
            });
            const vm = await createViewModel(admin);
            vm.askDeactivate("@alice:example.org");
            vm.confirmDeactivate();
            await settle();
            expect(vm.getSnapshot()).toMatchObject({
                error: { reason: "unreachable" },
                confirmDeactivate: { userId: "@alice:example.org" },
            });
        });

        it("never offers to deactivate the admin's own account", async () => {
            const vm = await createViewModel();
            vm.askDeactivate(SELF);
            expect(vm.getSnapshot().confirmDeactivate).toBeNull();
        });
    });

    it("ignores results that arrive after the page closed", async () => {
        let resolve: (users: AccountUser[]) => void = () => {};
        const admin = createAdmin({ listUsers: vi.fn(() => new Promise<AccountUser[]>((r) => (resolve = r))) });
        const vm = new AccountAdminViewModel({ admin, ownUserId: SELF });
        const listener = vi.fn();
        vm.subscribe(listener);
        vm.dispose();
        resolve(users);
        await settle();
        expect(listener).not.toHaveBeenCalled();
    });
});
