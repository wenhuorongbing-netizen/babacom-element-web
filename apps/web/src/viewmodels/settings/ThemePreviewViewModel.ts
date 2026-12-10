/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import {
    BaseViewModel,
    type ThemePreviewViewModel as ThemePreviewViewModelInterface,
    type ThemePreviewViewSnapshot,
} from "@element-hq/web-shared-components";

import SettingsStore from "../../settings/SettingsStore";
import { SettingLevel } from "../../settings/SettingLevel";
import dispatcher from "../../dispatcher/dispatcher";
import { Action } from "../../dispatcher/actions";

export interface ThemePreviewViewModelProps extends ThemePreviewViewSnapshot {
    /** The theme id that choosing this card stores in the `theme` setting. */
    id: string;
}

/** View model for one theme card in the appearance panel. */
export class ThemePreviewViewModel
    extends BaseViewModel<ThemePreviewViewSnapshot, ThemePreviewViewModelProps>
    implements ThemePreviewViewModelInterface
{
    public constructor(props: ThemePreviewViewModelProps) {
        const { id: _id, ...snapshot } = props;
        super(props, snapshot);
    }

    /** Applies the state the panel owns: which card is chosen, and whether the cards are locked. */
    public update(state: Pick<ThemePreviewViewSnapshot, "checked" | "disabled">): void {
        this.snapshot.merge(state);
    }

    public select = (): void => {
        if (this.snapshot.current.checked) return;
        const id = this.props.id;
        SettingsStore.setValue("theme", null, SettingLevel.DEVICE, id).catch(() => {
            // Saving failed, so put the stored theme back on screen.
            dispatcher.dispatch({ action: Action.RecheckTheme });
        });
        // The settings watcher only fires once the write comes back, so force the change locally.
        dispatcher.dispatch({ action: Action.RecheckTheme, forceTheme: id });
    };
}
