/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

// @vitest-environment happy-dom

import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render } from "test-utils-rtl";

import SenderProfile from "./SenderProfile";
import { type MemberInfo } from "../../../viewmodels/room/timeline/event-tile/DisambiguatedProfileViewModel";

vi.mock("../../../hooks/useUserStatus", () => ({ useUserStatus: () => undefined }));

const alice: MemberInfo = {
    userId: "@alice:example.org",
    roomId: "!room:example.org",
    rawDisplayName: "Alice",
    disambiguate: false,
};

describe("SenderProfile", () => {
    it("shows the Matrix ID of a sender whose name is unique", () => {
        const { container } = render(<SenderProfile senderId={alice.userId} member={alice} isEmote={false} />);

        expect(container.querySelector(".mx_DisambiguatedProfile_displayName")).toHaveTextContent("Alice");
        expect(container.querySelector(".mx_DisambiguatedProfile_mxid")).toHaveTextContent(alice.userId);
    });

    it("shows nothing extra when the display name is the Matrix ID", () => {
        const member = { ...alice, rawDisplayName: alice.userId };
        const { container } = render(<SenderProfile senderId={alice.userId} member={member} isEmote={false} />);

        expect(container.querySelector(".mx_DisambiguatedProfile_displayName")).toHaveTextContent(alice.userId);
        expect(container.querySelector(".mx_DisambiguatedProfile_mxid")).toBeNull();
    });
});
