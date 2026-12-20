/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { type SidebarUser } from "@element-hq/web-shared-components";
import { type MatrixClient } from "matrix-js-sdk/src/matrix";

import { OwnProfileStore } from "../../stores/OwnProfileStore";
import { mediaFromMxc } from "../../customisations/Media";

/** A square avatar thumbnail for an mxc URL, or undefined when there is none. */
export function thumbnailFromMxc(mxc: string | null | undefined, sizePx: number): string | undefined {
    return mxc ? (mediaFromMxc(mxc).getSquareThumbnailHttp(sizePx) ?? undefined) : undefined;
}

/** The signed-in person as the panel at the bottom of a sidebar shows them. */
export function ownSidebarUser(client: MatrixClient, avatarPx: number): SidebarUser {
    const id = client.getSafeUserId();
    return {
        id,
        name: OwnProfileStore.instance.displayName || id,
        avatarUrl: OwnProfileStore.instance.getHttpAvatarUrl(avatarPx) ?? undefined,
    };
}
