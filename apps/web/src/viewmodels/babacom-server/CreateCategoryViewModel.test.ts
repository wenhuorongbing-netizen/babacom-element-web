/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import { type MatrixClient } from "matrix-js-sdk/src/matrix";

import { CreateCategoryViewModel } from "./CreateCategoryViewModel";
import { addCategory } from "../../babacom/server/serverCategories";

vi.mock("../../babacom/server/serverCategories", () => ({ addCategory: vi.fn() }));

describe("CreateCategoryViewModel", () => {
    const client = {} as MatrixClient;
    let onCreated: Mock<(categoryId: string) => void>;
    let onCancel: Mock<() => void>;

    const createVm = (): CreateCategoryViewModel =>
        new CreateCategoryViewModel({ client, spaceId: "!space:x", onCreated, onCancel });

    beforeEach(() => {
        vi.mocked(addCategory).mockReset().mockResolvedValue("cat1");
        onCreated = vi.fn();
        onCancel = vi.fn();
    });

    it("starts empty", () => {
        expect(createVm().getSnapshot()).toEqual({ name: "", busy: false, error: null });
    });

    it("asks for a name instead of creating a category without one", async () => {
        const vm = createVm();
        vm.setName("   ");
        await vm.submit();
        expect(vm.getSnapshot().error).toBe("nameRequired");
        expect(addCategory).not.toHaveBeenCalled();
        vm.setName("Games");
        expect(vm.getSnapshot().error).toBeNull();
    });

    it("creates the category with the trimmed name", async () => {
        const vm = createVm();
        vm.setName("  Games ");
        await vm.submit();
        expect(addCategory).toHaveBeenCalledWith(client, "!space:x", "Games");
        expect(onCreated).toHaveBeenCalledWith("cat1");
    });

    it("shows a failure and lets the person try again", async () => {
        vi.mocked(addCategory).mockRejectedValueOnce(new Error("offline"));
        const vm = createVm();
        vm.setName("Games");
        await vm.submit();
        expect(vm.getSnapshot()).toMatchObject({ busy: false, error: "failed" });
        expect(onCreated).not.toHaveBeenCalled();
    });

    it("ignores a second submit and cancelling while creating", async () => {
        let finish!: (id: string) => void;
        vi.mocked(addCategory).mockReturnValue(new Promise((resolve) => (finish = resolve)));
        const vm = createVm();
        vm.setName("Games");
        const first = vm.submit();
        await vm.submit();
        vm.cancel();
        expect(addCategory).toHaveBeenCalledTimes(1);
        expect(onCancel).not.toHaveBeenCalled();
        finish("cat1");
        await first;
        expect(onCreated).toHaveBeenCalledTimes(1);
    });

    it("cancels when idle", () => {
        createVm().cancel();
        expect(onCancel).toHaveBeenCalled();
    });
});
