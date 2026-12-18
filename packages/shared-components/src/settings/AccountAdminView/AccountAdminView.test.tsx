/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import React from "react";
import { render, screen, within } from "@test-utils";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";

import { AccountAdminView, type AccountAdminViewModel, type AccountAdminViewSnapshot } from "./AccountAdminView";
import { MockViewModel } from "../../core/viewmodel";

const createSnapshot = (overrides: Partial<AccountAdminViewSnapshot> = {}): AccountAdminViewSnapshot => ({
    loading: false,
    error: null,
    users: [
        { id: "@ez-gamer:example.org", displayName: "Jack", isAdmin: true, deactivated: false, isSelf: true },
        { id: "@alice:example.org", displayName: "Alice", isAdmin: false, deactivated: false, isSelf: false },
        { id: "@gone:example.org", displayName: null, isAdmin: false, deactivated: true, isSelf: false },
    ],
    busyId: null,
    temporaryPassword: null,
    confirmDeactivate: null,
    notice: null,
    ...overrides,
});

type Actions = Omit<AccountAdminViewModel, keyof MockViewModel<AccountAdminViewSnapshot>>;

const createViewModel = (snapshot: AccountAdminViewSnapshot): AccountAdminViewModel =>
    Object.assign(new MockViewModel(snapshot), {
        refresh: vi.fn(),
        resetPassword: vi.fn(),
        copyTemporaryPassword: vi.fn(),
        dismissTemporaryPassword: vi.fn(),
        askDeactivate: vi.fn(),
        cancelDeactivate: vi.fn(),
        confirmDeactivate: vi.fn(),
    } satisfies Actions);

describe("AccountAdminView", () => {
    it("says when the list is loading", () => {
        render(<AccountAdminView vm={createViewModel(createSnapshot({ loading: true, users: [] }))} />);
        expect(screen.getByLabelText("Loading")).toBeInTheDocument();
    });

    it("shows each member's user ID and offers actions only on other active accounts", () => {
        render(<AccountAdminView vm={createViewModel(createSnapshot())} />);
        const self = screen.getByRole("listitem", { name: "@ez-gamer:example.org" });
        expect(self.textContent).toContain("Jack@ez-gamer:example.org · You · Admin");
        expect(within(self).queryByRole("button")).toBeNull();

        const alice = screen.getByRole("listitem", { name: "@alice:example.org" });
        expect(within(alice).getByRole("button", { name: "Reset password" })).toBeInTheDocument();
        expect(within(alice).getByRole("button", { name: "Deactivate" })).toBeInTheDocument();

        const gone = screen.getByRole("listitem", { name: "@gone:example.org" });
        expect(gone.textContent).toContain("Deactivated");
        expect(within(gone).queryByRole("button")).toBeNull();
    });

    it("resets a password and shows the temporary password once", async () => {
        const vm = createViewModel(createSnapshot());
        const { rerender } = render(<AccountAdminView vm={vm} />);
        const alice = screen.getByRole("listitem", { name: "@alice:example.org" });
        await userEvent.click(within(alice).getByRole("button", { name: "Reset password" }));
        expect(vm.resetPassword).toHaveBeenCalledWith("@alice:example.org");

        const shown = createViewModel(
            createSnapshot({
                temporaryPassword: { userId: "@alice:example.org", userName: "Alice", password: "Kp7xQm2RtW9vHn4Z" },
            }),
        );
        rerender(<AccountAdminView vm={shown} />);
        expect(screen.getByText("Temporary password for Alice")).toBeInTheDocument();
        expect(screen.getByLabelText("Temporary password")).toHaveTextContent("Kp7xQm2RtW9vHn4Z");
        await userEvent.click(screen.getByRole("button", { name: "Copy password" }));
        expect(shown.copyTemporaryPassword).toHaveBeenCalled();
        await userEvent.click(screen.getByRole("button", { name: "Close" }));
        expect(shown.dismissTemporaryPassword).toHaveBeenCalled();
    });

    it("asks before deactivating an account", async () => {
        const vm = createViewModel(createSnapshot());
        const { rerender } = render(<AccountAdminView vm={vm} />);
        const alice = screen.getByRole("listitem", { name: "@alice:example.org" });
        await userEvent.click(within(alice).getByRole("button", { name: "Deactivate" }));
        expect(vm.askDeactivate).toHaveBeenCalledWith("@alice:example.org");
        expect(vm.confirmDeactivate).not.toHaveBeenCalled();

        const asking = createViewModel(
            createSnapshot({ confirmDeactivate: { userId: "@alice:example.org", userName: "Alice" } }),
        );
        rerender(<AccountAdminView vm={asking} />);
        expect(screen.getByText("Deactivate Alice?")).toBeInTheDocument();
        expect(
            screen.getByText(/@alice:example.org will be signed out and can never sign in again/),
        ).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
        expect(asking.cancelDeactivate).toHaveBeenCalled();
        await userEvent.click(screen.getByRole("button", { name: "Deactivate account" }));
        expect(asking.confirmDeactivate).toHaveBeenCalled();
    });

    it.each([
        [{ reason: "unreachable" as const }, "Check that the SSH tunnel is open"],
        [{ reason: "notAdmin" as const }, "not a server admin"],
        [{ reason: "notFound" as const }, "no longer exists"],
        [{ reason: "rejected" as const }, "The server refused the request."],
        [{ reason: "rejected" as const, detail: "Bad name" }, "The server refused the request: Bad name"],
    ])("explains the %o error and offers a retry", async (error, text) => {
        const vm = createViewModel(createSnapshot({ error }));
        render(<AccountAdminView vm={vm} />);
        expect(screen.getByText(new RegExp(text.replace(/[.:]/g, "\\$&")))).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Retry" }));
        expect(vm.refresh).toHaveBeenCalled();
    });

    it("announces the result of the last action", () => {
        render(<AccountAdminView vm={createViewModel(createSnapshot({ notice: "userDeactivated" }))} />);
        expect(screen.getByRole("status")).toHaveTextContent("Account deactivated.");
    });

    it("disables the row an action is running on", () => {
        render(<AccountAdminView vm={createViewModel(createSnapshot({ busyId: "@alice:example.org" }))} />);
        const alice = screen.getByRole("listitem", { name: "@alice:example.org" });
        expect(within(alice).getByRole("button", { name: "Reset password" })).toBeDisabled();
    });
});
