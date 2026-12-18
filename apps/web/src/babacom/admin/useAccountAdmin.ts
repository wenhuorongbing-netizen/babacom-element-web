/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { useEffect, useState } from "react";
import { type MatrixClient } from "matrix-js-sdk/src/matrix";

import SdkConfig from "../../SdkConfig";
import { type AccountAdmin } from "./AccountAdmin";
import { SynapseAccountAdmin } from "./SynapseAccountAdmin";

/**
 * The account admin service for the signed-in user, or `null` while checking and whenever the admin page should stay
 * hidden: no `babacom.admin_api_base_url` in the config, the user is not a server admin, or the admin API cannot be
 * reached (for example the SSH tunnel is closed).
 */
export function useAccountAdmin(client: MatrixClient | undefined): AccountAdmin | null {
    const [admin, setAdmin] = useState<AccountAdmin | null>(null);
    const baseUrl = SdkConfig.get("babacom")?.admin_api_base_url;
    const accessToken = client?.getAccessToken();
    const userId = client?.getUserId();

    useEffect(() => {
        setAdmin(null);
        if (!baseUrl || !accessToken || !userId) return;
        let cancelled = false;
        const candidate = new SynapseAccountAdmin({ baseUrl, accessToken, userId });
        candidate.isAdmin().then(
            (isAdmin) => {
                if (!cancelled && isAdmin) setAdmin(candidate);
            },
            // Unreachable or refused: keep the page hidden, as for any other user.
            () => {},
        );
        return () => {
            cancelled = true;
        };
    }, [baseUrl, accessToken, userId]);

    return admin;
}
