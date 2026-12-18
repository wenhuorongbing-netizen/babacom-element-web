/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import {
    BaseViewModel,
    type ChannelHeaderPanel,
    type ChannelHeaderViewModel as ChannelHeaderViewModelContract,
    type ChannelHeaderViewSnapshot,
} from "@element-hq/web-shared-components";
import { type Room, RoomEvent, RoomStateEvent } from "matrix-js-sdk/src/matrix";

import { type ChannelKind } from "../../babacom/server/serverEvents";
import { getTopic } from "../../hooks/room/useTopic";
import type RightPanelStore from "../../stores/right-panel/RightPanelStore";
import { RightPanelPhases } from "../../stores/right-panel/RightPanelStorePhases";
import { UPDATE_EVENT } from "../../stores/AsyncStore";

/** Remembers whether the person keeps the member list open in server channels, as Discord does. */
export interface MemberListPreference {
    get: () => boolean;
    set: (open: boolean) => void;
}

const MEMBER_LIST_KEY = "babacom.memberListOpen";

/** Keeps the member list choice in local storage on this device. Open unless the person closed it. */
export const localMemberListPreference: MemberListPreference = {
    get: () => localStorage.getItem(MEMBER_LIST_KEY) !== "false",
    set: (open) => localStorage.setItem(MEMBER_LIST_KEY, String(open)),
};

interface Props {
    room: Room;
    kind: ChannelKind;
    rightPanelStore: RightPanelStore;
    /** Opens message search for the channel. */
    search: () => void;
    memberListPreference?: MemberListPreference;
    /** Whether the window has room for the member list beside the messages. */
    isWide?: () => boolean;
}

const PANEL_BY_PHASE: Partial<Record<RightPanelPhases, ChannelHeaderPanel>> = {
    [RightPanelPhases.MemberList]: "members",
    [RightPanelPhases.MemberInfo]: "members",
    [RightPanelPhases.ThreadPanel]: "threads",
    [RightPanelPhases.ThreadView]: "threads",
    [RightPanelPhases.PinnedMessages]: "pins",
};

/** Below this width the member list would squeeze the messages, so it stays closed unless asked for. */
const WIDE_QUERY = "(min-width: 1024px)";

/**
 * Drives the header of a BabaCom server channel. The member list is open by default in server channels and the
 * person's choice to close or open it is remembered for every channel.
 */
export class ChannelHeaderViewModel
    extends BaseViewModel<ChannelHeaderViewSnapshot, Props>
    implements ChannelHeaderViewModelContract
{
    public constructor(props: Props) {
        super(props, ChannelHeaderViewModel.buildSnapshot(props));
        this.disposables.trackListener(props.room, RoomEvent.Name, this.refresh);
        this.disposables.trackListener(props.room, RoomStateEvent.Events, this.refresh);
        this.disposables.trackListener(props.rightPanelStore, UPDATE_EVENT, this.onRightPanelUpdate);
    }

    private get preference(): MemberListPreference {
        return this.props.memberListPreference ?? localMemberListPreference;
    }

    private static openPanel({ room, rightPanelStore }: Props): ChannelHeaderPanel {
        if (!rightPanelStore.isOpenForRoom(room.roomId)) return null;
        const phase = rightPanelStore.currentCardForRoom(room.roomId).phase;
        return (phase ? PANEL_BY_PHASE[phase] : undefined) ?? null;
    }

    private static buildSnapshot(props: Props): ChannelHeaderViewSnapshot {
        return {
            name: props.room.name,
            kind: props.kind,
            topic: getTopic(props.room)?.text || null,
            openPanel: ChannelHeaderViewModel.openPanel(props),
        };
    }

    private refresh = (): void => {
        this.snapshot.merge({ name: this.props.room.name, topic: getTopic(this.props.room)?.text || null });
    };

    /** Follow the right panel, and remember when the person opens or closes the member list in any way. */
    private onRightPanelUpdate = (): void => {
        const before = this.snapshot.current.openPanel;
        const after = ChannelHeaderViewModel.openPanel(this.props);
        if (after === "members" && before !== "members") this.preference.set(true);
        else if (before === "members" && after === null) this.preference.set(false);
        this.snapshot.merge({ openPanel: after });
    };

    /**
     * Opens the member list when the person keeps it open and nothing else is open beside the channel. Call once the
     * header is on screen.
     */
    public showMemberListIfPreferred(): void {
        const { room, rightPanelStore } = this.props;
        const isWide = this.props.isWide ?? (() => window.matchMedia?.(WIDE_QUERY).matches ?? true);
        if (!this.preference.get() || !isWide() || rightPanelStore.isOpenForRoom(room.roomId)) return;
        rightPanelStore.setCards([{ phase: RightPanelPhases.MemberList }], true, room.roomId);
    }

    public openChannelInfo = (): void => {
        this.props.rightPanelStore.showOrHidePhase(RightPanelPhases.RoomSummary);
    };

    public toggleThreads = (): void => {
        this.props.rightPanelStore.showOrHidePhase(RightPanelPhases.ThreadPanel);
    };

    public togglePins = (): void => {
        this.props.rightPanelStore.showOrHidePhase(RightPanelPhases.PinnedMessages);
    };

    public toggleMemberList = (): void => {
        const { room, rightPanelStore } = this.props;
        if (this.snapshot.current.openPanel === "members") {
            rightPanelStore.hide(room.roomId);
        } else {
            rightPanelStore.setCards([{ phase: RightPanelPhases.MemberList }], true, room.roomId);
        }
    };

    public search = (): void => {
        this.props.search();
    };
}
