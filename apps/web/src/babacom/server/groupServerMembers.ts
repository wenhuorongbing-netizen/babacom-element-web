/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { SEPARATOR, type MemberWithSeparator } from "../../components/viewmodels/memberlist/MemberListViewModel";

function isJoinedMember(item: MemberWithSeparator): boolean {
    return item !== SEPARATOR && "member" in item && !!item.member && !item.member.isInvite;
}

/**
 * Splits the joined members of a server channel into an online and an offline section, like Discord does.
 * Idle ("unavailable") counts as online. Invited members, and the separator before them, stay after the offline section.
 * An empty section gets no heading. Without presence the list is returned unchanged.
 *
 * @param items - The member list as the view model builds it: joined members, then an optional separator and invites.
 * @param isPresenceEnabled - Whether the homeserver provides presence.
 */
export function groupServerMembers(items: MemberWithSeparator[], isPresenceEnabled: boolean): MemberWithSeparator[] {
    if (!isPresenceEnabled) return items;

    let joinedEnd = 0;
    while (joinedEnd < items.length && isJoinedMember(items[joinedEnd])) joinedEnd++;
    if (joinedEnd === 0) return items;

    const online: MemberWithSeparator[] = [];
    const offline: MemberWithSeparator[] = [];
    for (const item of items.slice(0, joinedEnd)) {
        const state = item !== SEPARATOR && "member" in item ? item.member?.presenceState : undefined;
        (state === "online" || state === "unavailable" ? online : offline).push(item);
    }

    return [
        ...(online.length ? [{ section: "online" as const, count: online.length }, ...online] : []),
        ...(offline.length ? [{ section: "offline" as const, count: offline.length }, ...offline] : []),
        ...items.slice(joinedEnd),
    ];
}
