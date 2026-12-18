/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import { type MatrixClient } from "matrix-js-sdk/src/matrix";

import { CreateServerViewModel } from "./CreateServerViewModel";
import { type CreatedServer, createServer } from "../../babacom/server/createServer";

vi.mock("../../babacom/server/createServer", () => ({ createServer: vi.fn() }));

const CREATED = { spaceId: "!space:x", textChannelId: "!text:x", voiceChannelId: "!voice:x" };

describe("CreateServerViewModel", () => {
    const client = {} as MatrixClient;
    let onCreated: Mock<(server: CreatedServer) => void>;
    let onCancel: Mock<() => void>;
    let previewUrl: { create: Mock<(file: File) => string>; revoke: Mock<(url: string) => void> };

    const createVm = (): CreateServerViewModel =>
        new CreateServerViewModel({ client, defaultName: "Alice's server", onCreated, onCancel, previewUrl });

    beforeEach(() => {
        vi.mocked(createServer).mockReset();
        onCreated = vi.fn();
        onCancel = vi.fn();
        let n = 0;
        previewUrl = { create: vi.fn((): string => `blob:${++n}`), revoke: vi.fn() };
    });

    it("starts with the suggested name and no icon", () => {
        expect(createVm().getSnapshot()).toEqual({ name: "Alice's server", iconUrl: null, busy: false, error: null });
    });

    it("asks for a name instead of creating a server without one", async () => {
        const vm = createVm();
        vm.setName("   ");
        await vm.submit();
        expect(vm.getSnapshot().error).toBe("nameRequired");
        expect(createServer).not.toHaveBeenCalled();
        vm.setName("Games");
        expect(vm.getSnapshot().error).toBeNull();
    });

    it("creates the server with the trimmed name and chosen icon", async () => {
        vi.mocked(createServer).mockResolvedValue(CREATED);
        const vm = createVm();
        const icon = new File(["png"], "icon.png");
        vm.setName("  Games ");
        vm.setIcon(icon);
        expect(vm.getSnapshot().iconUrl).toBe("blob:1");

        await vm.submit();
        expect(createServer).toHaveBeenCalledWith(client, "Games", expect.any(Object), icon);
        expect(Object.keys(vi.mocked(createServer).mock.calls[0][2])).toEqual([
            "textCategory",
            "voiceCategory",
            "textChannel",
            "voiceChannel",
        ]);
        expect(onCreated).toHaveBeenCalledWith(CREATED);
    });

    it("shows a failure and lets the person try again", async () => {
        vi.mocked(createServer).mockRejectedValueOnce(new Error("offline"));
        const vm = createVm();
        await vm.submit();
        expect(vm.getSnapshot()).toMatchObject({ busy: false, error: "failed" });
        expect(onCreated).not.toHaveBeenCalled();
    });

    it("ignores a second submit and cancelling while creating", async () => {
        let finish!: (value: typeof CREATED) => void;
        vi.mocked(createServer).mockReturnValue(new Promise((resolve) => (finish = resolve)));
        const vm = createVm();
        const first = vm.submit();
        expect(vm.getSnapshot().busy).toBe(true);
        await vm.submit();
        vm.cancel();
        expect(createServer).toHaveBeenCalledTimes(1);
        expect(onCancel).not.toHaveBeenCalled();
        finish(CREATED);
        await first;
        expect(onCreated).toHaveBeenCalledTimes(1);
    });

    it("cancels when idle", () => {
        createVm().cancel();
        expect(onCancel).toHaveBeenCalled();
    });

    it("releases icon previews when the icon changes and when disposed", () => {
        const vm = createVm();
        vm.setIcon(new File(["a"], "a.png"));
        vm.setIcon(new File(["b"], "b.png"));
        expect(previewUrl.revoke).toHaveBeenCalledWith("blob:1");
        vm.setIcon(null);
        expect(previewUrl.revoke).toHaveBeenCalledWith("blob:2");
        expect(vm.getSnapshot().iconUrl).toBeNull();
        vm.setIcon(new File(["c"], "c.png"));
        vm.dispose();
        expect(previewUrl.revoke).toHaveBeenCalledWith("blob:3");
    });
});
