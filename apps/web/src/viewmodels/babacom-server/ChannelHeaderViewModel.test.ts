/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

// @vitest-environment happy-dom

import { EventEmitter } from "node:events";
import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import { EventType, type MatrixEvent, type Room, RoomEvent, RoomStateEvent } from "matrix-js-sdk/src/matrix";

import { ChannelHeaderViewModel, type MemberListPreference } from "./ChannelHeaderViewModel";
import { RightPanelPhases } from "../../stores/right-panel/RightPanelStorePhases";
import type RightPanelStore from "../../stores/right-panel/RightPanelStore";

/** A right panel with one room's state, enough for the header. */
class FakeRightPanel extends EventEmitter {
    public open = false;
    public phase: RightPanelPhases | null = null;
    public isOpenForRoom = (): boolean => this.open;
    public currentCardForRoom = (): { phase: RightPanelPhases | null } => ({ phase: this.phase });
    public setCards = vi.fn((cards: Array<{ phase: RightPanelPhases }>) => this.set(true, cards[0].phase));
    public hide = vi.fn(() => this.set(false, this.phase));
    public showOrHidePhase = vi.fn();
    public set(open: boolean, phase: RightPanelPhases | null): void {
        this.open = open;
        this.phase = phase;
        this.emit("update");
    }
}

function channel(topic?: string): Room & EventEmitter {
    const state = topic
        ? [{ getType: () => EventType.RoomTopic, getContent: () => ({ topic }) } as unknown as MatrixEvent]
        : [];
    return Object.assign(new EventEmitter(), {
        roomId: "!general",
        name: "general",
        currentState: {
            getStateEvents: (type: string) => state.find((ev) => ev.getType() === type) ?? null,
        },
    }) as unknown as Room & EventEmitter;
}

describe("ChannelHeaderViewModel", () => {
    let panel: FakeRightPanel;
    let preference: MemberListPreference & { open: boolean };
    let search: Mock<() => void>;

    const createVm = (room = channel("Say hi"), isWide = true): ChannelHeaderViewModel =>
        new ChannelHeaderViewModel({
            room,
            kind: "text",
            rightPanelStore: panel as unknown as RightPanelStore,
            search,
            memberListPreference: preference,
            isWide: () => isWide,
        });

    beforeEach(() => {
        panel = new FakeRightPanel();
        preference = {
            open: true,
            get: () => preference.open,
            set: (open) => {
                preference.open = open;
            },
        };
        search = vi.fn<() => void>();
    });

    it("shows the channel name and topic, and follows renames", () => {
        const room = channel("Say hi");
        const vm = createVm(room);
        expect(vm.getSnapshot()).toEqual({ name: "general", kind: "text", topic: "Say hi", openPanel: null });

        room.name = "chat";
        room.emit(RoomEvent.Name);
        expect(vm.getSnapshot().name).toBe("chat");
        room.emit(RoomStateEvent.Events);
        expect(createVm(channel()).getSnapshot().topic).toBeNull();
    });

    it("opens the member list when the person keeps it open and the window is wide", () => {
        createVm().showMemberListIfPreferred();
        expect(panel.setCards).toHaveBeenCalledWith([{ phase: RightPanelPhases.MemberList }], true, "!general");
    });

    it("leaves the panel alone when the person closed the list, the window is narrow or another panel is open", () => {
        preference.open = false;
        createVm().showMemberListIfPreferred();
        preference.open = true;
        createVm(channel(), false).showMemberListIfPreferred();
        panel.set(true, RightPanelPhases.ThreadPanel);
        createVm().showMemberListIfPreferred();
        expect(panel.setCards).not.toHaveBeenCalled();
    });

    it("toggles the member list and remembers the choice, however the panel was closed", () => {
        const vm = createVm();
        vm.toggleMemberList();
        expect(vm.getSnapshot().openPanel).toBe("members");
        expect(preference.open).toBe(true);

        vm.toggleMemberList();
        expect(panel.hide).toHaveBeenCalledWith("!general");
        expect(vm.getSnapshot().openPanel).toBeNull();
        expect(preference.open).toBe(false);

        // Opening it from the panel itself and closing it with the panel's own close button count too
        panel.set(true, RightPanelPhases.MemberList);
        expect(preference.open).toBe(true);
        panel.set(false, RightPanelPhases.MemberList);
        expect(preference.open).toBe(false);
    });

    it("marks threads and pins as open, and switching to them keeps the member list choice", () => {
        const vm = createVm();
        panel.set(true, RightPanelPhases.MemberList);
        panel.set(true, RightPanelPhases.ThreadView);
        expect(vm.getSnapshot().openPanel).toBe("threads");
        panel.set(true, RightPanelPhases.PinnedMessages);
        expect(vm.getSnapshot().openPanel).toBe("pins");
        expect(preference.open).toBe(true);
    });

    it("hands the other buttons to the right panel and search", () => {
        const vm = createVm();
        vm.toggleThreads();
        vm.togglePins();
        vm.openChannelInfo();
        vm.search();
        expect(panel.showOrHidePhase.mock.calls.map(([phase]) => phase)).toEqual([
            RightPanelPhases.ThreadPanel,
            RightPanelPhases.PinnedMessages,
            RightPanelPhases.RoomSummary,
        ]);
        expect(search).toHaveBeenCalled();
    });

    it("stops listening when disposed", () => {
        const vm = createVm();
        vm.dispose();
        expect(panel.listenerCount("update")).toBe(0);
    });
});
