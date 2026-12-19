/*
 * Copyright 2026 Element Creations Ltd.
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR GPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import type { CollapseOnCallResizeBehaviour } from "./CollapseOnCallResizeBehaviour";
import { CollapseOnWindowResizeBehaviour } from "./CollapseOnWindowResizeBehaviour";

/**
 * The auto-collapse behaviours used by the app.
 */
// BabaCom: no collapse on call, because a collapsed left panel is inert and disables the voice controls in it.
export const Behaviours: (typeof CollapseOnWindowResizeBehaviour | typeof CollapseOnCallResizeBehaviour)[] = [
    CollapseOnWindowResizeBehaviour,
];
