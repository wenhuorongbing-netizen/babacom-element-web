/*
Copyright 2024 New Vector Ltd.
Copyright 2022 The Matrix.org Foundation C.I.C.

SPDX-License-Identifier: AGPL-3.0-only OR GPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

// @vitest-environment happy-dom

import React from "react";
import { describe, it, expect, afterEach } from "vitest";
import { render, screen } from "test-utils-rtl";

import AuthHeaderLogo from "./AuthHeaderLogo";
import SdkConfig from "../../../SdkConfig.ts";

describe("<AuthHeaderLogo />", () => {
    it("should match snapshot", () => {
        const { asFragment } = render(<AuthHeaderLogo />);
        expect(asFragment()).toMatchSnapshot();
    });

    it("should keep the Element wordmark alone when only the brand name changes", () => {
        SdkConfig.add({ brand: "Test" });
        render(<AuthHeaderLogo />);
        expect(screen.getByRole("img")).toHaveAttribute("alt", "Element");
        expect(screen.queryByText("Test")).not.toBeInTheDocument();
    });

    it("should show the brand name and tagline beside a deployment's own logo", () => {
        SdkConfig.add({ brand: "BabaCom", branding: { auth_header_logo_url: "vector-icons/babacom-mark.svg" } });
        const { container } = render(<AuthHeaderLogo />);
        expect(screen.getByText("BabaCom")).toBeInTheDocument();
        expect(screen.getByText("Voice, chat and screen sharing with your friends.")).toBeInTheDocument();
        expect(container.querySelector("img")).toHaveAttribute("src", "vector-icons/babacom-mark.svg");
    });

    afterEach(() => {
        SdkConfig.reset();
    });
});
