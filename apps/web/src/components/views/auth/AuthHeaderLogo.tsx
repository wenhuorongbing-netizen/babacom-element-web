/*
Copyright 2019-2024 New Vector Ltd.
Copyright 2015, 2016 OpenMarket Ltd

SPDX-License-Identifier: AGPL-3.0-only OR GPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import React from "react";

import SdkConfig from "../../../SdkConfig";
import { _t } from "../../../languageHandler";

const ELEMENT_LOGO_URL = "themes/element/img/logos/element-logo.svg";

export default class AuthHeaderLogo extends React.PureComponent {
    public render(): React.ReactElement {
        const brandingConfig = SdkConfig.getObject("branding");
        const logoUrl = brandingConfig?.get("auth_header_logo_url") ?? ELEMENT_LOGO_URL;
        const brand = SdkConfig.get("brand");

        // Element's logo is a wordmark. A deployment's own logo is a square mark, so its name and tagline go beside it.
        if (logoUrl === ELEMENT_LOGO_URL) {
            return (
                <aside className="mx_AuthHeaderLogo">
                    <img src={logoUrl} alt="Element" />
                </aside>
            );
        }

        return (
            <aside className="mx_AuthHeaderLogo mx_AuthHeaderLogo_brand">
                <img src={logoUrl} alt="" />
                <p className="mx_AuthHeaderLogo_name">{brand}</p>
                <p className="mx_AuthHeaderLogo_tagline">{_t("auth|brand_tagline")}</p>
            </aside>
        );
    }
}
