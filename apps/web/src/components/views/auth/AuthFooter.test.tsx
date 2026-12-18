/*
Copyright 2024 New Vector Ltd.
Copyright 2022 The Matrix.org Foundation C.I.C.

SPDX-License-Identifier: AGPL-3.0-only OR GPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

// @vitest-environment happy-dom

import React from "react";
import { describe, it, expect, afterEach } from "vitest";
import { render } from "test-utils-rtl";

import AuthFooter from "./AuthFooter";
import SdkConfig from "../../../SdkConfig.ts";

describe("<AuthFooter />", () => {
    it("should match snapshot", () => {
        const { asFragment } = render(<AuthFooter />);
        expect(asFragment()).toMatchSnapshot();
    });

    it("should render nothing when the configured link list is empty", () => {
        SdkConfig.add({ branding: { auth_footer_links: [] } });
        const { container } = render(<AuthFooter />);
        expect(container).toBeEmptyDOMElement();
    });

    afterEach(() => {
        SdkConfig.reset();
    });
});
