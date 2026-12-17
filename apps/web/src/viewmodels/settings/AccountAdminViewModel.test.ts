/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

// @vitest-environment happy-dom

import { describe, expect, it, vi, type Mocked } from "vitest";

import { AccountAdminViewModel } from "./AccountAdminViewModel";
import { type AccountAdmin, type AccountUser, type Invite } from "../../babacom/admin/AccountAdmin";
import { AccountAdminError } from "../../babacom/admin/AccountAdminError";

const NOW = new Date("2026-12-17T12:00:00Z");
const DAY_MS = 24 * 60 * 60 * 1000;
const SELF = "@ez-gamer:example.org";

const invite = (overrides: Partial<Invite> = {}): Invite => ({
    code: "abcd1234",
    usesAllowed: 1,
    pending: 0,
    completed: 0,
    usesLeft: 1,
    expiresAt: null,
    ...overrides,
});

const users: AccountUser[] = [
    { id: SELF, displayName: "Jack", isAdmin: true, deactivated: false },
    { id: "@alice:example.org", displayName: "Alice", isAdmin: false, deactivated: false },
    { id: "@bob:example.org", displayName: null, isAdmin: false, deactivated: false },
];

function createAdmin(overrides: Partial<AccountAdmin> = {}): Mocked<AccountAdmin> {
    return {
        isAdmin: vi.fn().mockResolvedValue(true),
        listInvites: vi.fn().mockResolvedValue([invite()]),
        createInvite: vi.fn(),
        revokeInvite: vi.fn().mockResolvedValue(undefined),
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
    const vm = new AccountAdminViewModel({ admin, ownUserId: SELF, copy, now: () => NOW });
    await settle();
    return vm;
}

describe("AccountAdminViewModel", () => {
    it("loads invite codes and accounts, marking the admin's own row", async () => {
        const admin = createAdmin({
            listInvites: vi
                .fn()
                .mockResolvedValue([
                    invite(),
                    invite({ code: "old", expiresAt: new Date(NOW.getTime() - DAY_MS) }),
                    invite({ code: "later", expiresAt: new Date(NOW.getTime() + DAY_MS) }),
                ]),
        });
        const vm = new AccountAdminViewModel({ admin, ownUserId: SELF, now: () => NOW });
        expect(vm.getSnapshot().loading).toBe(true);
        await settle();

        const snapshot = vm.getSnapshot();
        expect(snapshot.loading).toBe(false);
        expect(snapshot.error).toBeNull();
        expect(snapshot.invites.map((i) => [i.code, i.expired, i.expiresText === null])).toEqual([
            ["abcd1234", false, true],
            ["old", true, false],
            ["later", false, false],
        ]);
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

    describe("creating an invite code", () => {
        it("checks the number of uses as it is typed", async () => {
            const vm = await createViewModel();
            for (const [text, invalid] of [
                ["5", false],
                ["100", false],
                ["0", true],
                ["101", true],
                ["2.5", true],
                ["", true],
                ["abc", true],
            ] as const) {
                vm.setNewInviteUses(text);
                expect(vm.getSnapshot()).toMatchObject({ newInviteUses: text, newInviteUsesInvalid: invalid });
            }
        });

        it("does not call the server with an invalid number of uses", async () => {
            const admin = createAdmin();
            const vm = await createViewModel(admin);
            vm.setNewInviteUses("0");
            vm.createInvite();
            expect(admin.createInvite).not.toHaveBeenCalled();
        });

        it("creates a code with the chosen uses and expiry and lists it first", async () => {
            const created = invite({ code: "new12345", usesAllowed: 3, usesLeft: 3 });
            const admin = createAdmin({ createInvite: vi.fn().mockResolvedValue(created) });
            const vm = await createViewModel(admin);

            vm.setNewInviteUses("3");
            vm.setNewInviteExpiry("30");
            vm.createInvite();
            expect(vm.getSnapshot().creatingInvite).toBe(true);
            await settle();

            expect(admin.createInvite).toHaveBeenCalledWith({
                uses: 3,
                expiresAt: new Date(NOW.getTime() + 30 * DAY_MS),
            });
            expect(vm.getSnapshot()).toMatchObject({ creatingInvite: false, notice: "inviteCreated" });
            expect(vm.getSnapshot().invites.map((i) => i.code)).toEqual(["new12345", "abcd1234"]);
        });

        it("creates a code that never expires", async () => {
            const admin = createAdmin({ createInvite: vi.fn().mockResolvedValue(invite({ code: "forever" })) });
            const vm = await createViewModel(admin);
            vm.setNewInviteExpiry("never");
            vm.createInvite();
            await settle();
            expect(admin.createInvite).toHaveBeenCalledWith({ uses: 1, expiresAt: undefined });
        });

        it("shows why creating failed", async () => {
            const admin = createAdmin({
                createInvite: vi.fn().mockRejectedValue(new AccountAdminError("unreachable", "down")),
            });
            const vm = await createViewModel(admin);
            vm.createInvite();
            await settle();
            expect(vm.getSnapshot()).toMatchObject({ creatingInvite: false, error: { reason: "unreachable" } });
        });
    });

    it("copies an invite code and says whether it worked", async () => {
        const copy = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
        const vm = await createViewModel(createAdmin(), copy);

        vm.copyInvite("abcd1234");
        await settle();
        expect(copy).toHaveBeenCalledWith("abcd1234");
        expect(vm.getSnapshot().notice).toBe("inviteCopied");

        vm.copyInvite("abcd1234");
        await settle();
        expect(vm.getSnapshot().notice).toBe("copyFailed");
    });

    it("revokes an invite code and removes it from the list", async () => {
        const admin = createAdmin();
        const vm = await createViewModel(admin);
        vm.revokeInvite("abcd1234");
        expect(vm.getSnapshot().busyId).toBe("abcd1234");
        await settle();

        expect(admin.revokeInvite).toHaveBeenCalledWith("abcd1234");
        expect(vm.getSnapshot()).toMatchObject({ busyId: null, notice: "inviteRevoked", invites: [] });
    });

    it("keeps a code listed when revoking it fails", async () => {
        const admin = createAdmin({ revokeInvite: vi.fn().mockRejectedValue(new AccountAdminError("notFound", "")) });
        const vm = await createViewModel(admin);
        vm.revokeInvite("abcd1234");
        await settle();
        expect(vm.getSnapshot()).toMatchObject({ busyId: null, error: { reason: "notFound" } });
        expect(vm.getSnapshot().invites).toHaveLength(1);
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
            vm.revokeInvite("abcd1234");
            await settle();
            expect(admin.resetPassword).toHaveBeenCalledTimes(1);
            expect(admin.revokeInvite).not.toHaveBeenCalled();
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
        const vm = new AccountAdminViewModel({ admin, ownUserId: SELF, now: () => NOW });
        const listener = vi.fn();
        vm.subscribe(listener);
        vm.dispose();
        resolve(users);
        await settle();
        expect(listener).not.toHaveBeenCalled();
    });
});
