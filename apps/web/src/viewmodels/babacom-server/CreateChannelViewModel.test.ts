/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import { type MatrixClient } from "matrix-js-sdk/src/matrix";

import { CreateChannelViewModel } from "./CreateChannelViewModel";
import { createChannel } from "../../babacom/server/createServer";
import { nextChannelOrder } from "../../babacom/server/serverCategories";

vi.mock("../../babacom/server/createServer", () => ({ createChannel: vi.fn() }));
vi.mock("../../babacom/server/serverCategories", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../../babacom/server/serverCategories")>()),
    nextChannelOrder: vi.fn(),
}));

describe("CreateChannelViewModel", () => {
    const space = { roomId: "!space:x" };
    const client = { getRoom: vi.fn() } as unknown as MatrixClient;
    let onCreated: Mock<(roomId: string, kind: "text" | "voice") => void>;
    let onCancel: Mock<() => void>;

    const createVm = (initialKind?: "text" | "voice"): CreateChannelViewModel =>
        new CreateChannelViewModel({
            client,
            spaceId: "!space:x",
            categoryId: "cat",
            initialKind,
            onCreated,
            onCancel,
        });

    beforeEach(() => {
        vi.mocked(createChannel).mockReset().mockResolvedValue("!new:x");
        vi.mocked(nextChannelOrder).mockReset().mockReturnValue("t");
        vi.mocked(client.getRoom)
            .mockReset()
            .mockReturnValue(space as never);
        onCreated = vi.fn();
        onCancel = vi.fn();
    });

    it("starts as a text channel with no name, or the requested type", () => {
        expect(createVm().getSnapshot()).toEqual({ kind: "text", name: "", busy: false, error: null });
        expect(createVm("voice").getSnapshot().kind).toBe("voice");
    });

    it("asks for a name instead of creating a channel without one", async () => {
        const vm = createVm();
        vm.setName("   ");
        await vm.submit();
        expect(vm.getSnapshot().error).toBe("nameRequired");
        expect(createChannel).not.toHaveBeenCalled();
        vm.setName("chat");
        expect(vm.getSnapshot().error).toBeNull();
    });

    it("creates a text channel with a Discord-style name, last in its category", async () => {
        const vm = createVm();
        vm.setName("  Game Night ");
        await vm.submit();
        expect(nextChannelOrder).toHaveBeenCalledWith(space, "cat");
        expect(createChannel).toHaveBeenCalledWith(client, "!space:x", "game-night", "text", "cat", { order: "t" });
        expect(onCreated).toHaveBeenCalledWith("!new:x", expect.any(String));
    });

    it("keeps voice channel names as typed apart from trimming", async () => {
        const vm = createVm();
        vm.setKind("voice");
        vm.setName(" Game Night ");
        await vm.submit();
        expect(createChannel).toHaveBeenCalledWith(client, "!space:x", "Game Night", "voice", "cat", { order: "t" });
    });

    it("shows a failure and lets the person try again", async () => {
        vi.mocked(createChannel).mockRejectedValueOnce(new Error("offline"));
        const vm = createVm();
        vm.setName("chat");
        await vm.submit();
        expect(vm.getSnapshot()).toMatchObject({ busy: false, error: "failed" });
        expect(onCreated).not.toHaveBeenCalled();
        await vm.submit();
        expect(onCreated).toHaveBeenCalledWith("!new:x", expect.any(String));
    });

    it("ignores a second submit and cancelling while creating", async () => {
        let finish!: (roomId: string) => void;
        vi.mocked(createChannel).mockReturnValue(new Promise((resolve) => (finish = resolve)));
        const vm = createVm();
        vm.setName("chat");
        const first = vm.submit();
        await vm.submit();
        vm.cancel();
        expect(createChannel).toHaveBeenCalledTimes(1);
        expect(onCancel).not.toHaveBeenCalled();
        finish("!new:x");
        await first;
        expect(onCreated).toHaveBeenCalledTimes(1);
    });

    it("cancels when idle", () => {
        createVm().cancel();
        expect(onCancel).toHaveBeenCalled();
    });
});
