/*
 * Copyright 2026 Jack
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
 * Please see LICENSE files in the repository root for full details.
 */

import { type Room } from "matrix-js-sdk/src/matrix";

import SdkConfig from "../../SdkConfig";
import { SERVER_EVENT_TYPE } from "./serverEvents";

/** Whether this deployment uses BabaCom servers, set by `babacom.servers` in config.json. */
export function serversEnabled(): boolean {
    return SdkConfig.get("babacom")?.servers === true;
}

/** Whether the room is a space created as a BabaCom server. */
export function isBabacomServer(room: Room | null | undefined): room is Room {
    if (!room?.isSpaceRoom()) return false;
    return !!room.currentState.getStateEvents(SERVER_EVENT_TYPE, "");
}
