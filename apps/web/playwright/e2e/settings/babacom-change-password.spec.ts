/*
Copyright 2026 Jack

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import babacomConfig from "../../../config.babacom.json" with { type: "json" };
import { test, expect } from "../../element-web-test";
import { logIntoElement, logOutOfElement } from "../crypto/utils";

/**
 * BabaCom collects no email, so a friend who knows their password changes it in Settings → Account; there is no
 * reset-by-email. Check that the new password replaces the old one on the server, not just in the form.
 */
test.use({
    // BabaCom's feature flags, so the Account tab looks as it ships.
    config: { setting_defaults: { ...babacomConfig.setting_defaults, language: "en" } },
});

const OLD_PASSWORD = "first password for babacom";
const NEW_PASSWORD = "second password for babacom";

test("a changed password signs in and the old one no longer does", async ({ page, app, homeserver }) => {
    // Signs in through the UI rather than the `user` fixture, which would put the old session back on every load.
    const username = `pwchange${Date.now().toString(36)}`;
    const credentials = await homeserver.registerUser(username, OLD_PASSWORD);
    await logIntoElement(page, credentials);
    await expect(page.getByRole("button", { name: "User menu", exact: true })).toBeVisible();

    // Find the form by its labels: CI runs the shipped build, which strips test IDs such as "accountSection".
    const settingsDialog = await app.settings.openUserSettings("Account");
    await settingsDialog.getByLabel("Current password").fill(OLD_PASSWORD);
    await settingsDialog.getByLabel("New Password").fill(NEW_PASSWORD);
    await settingsDialog.getByLabel("Confirm password").fill(NEW_PASSWORD);
    await settingsDialog.getByRole("button", { name: "Change Password" }).click();

    const success = page.getByRole("dialog").filter({ hasText: "Your password was successfully changed." });
    await expect(success).toBeVisible();
    await success.getByRole("button", { name: "OK" }).click();
    await app.settings.closeDialog();

    // This account never set up key backup, so Element warns that it will lose its keys.
    await logOutOfElement(page, true);

    await logIntoElement(page, { ...credentials, password: OLD_PASSWORD });
    await expect(page.getByText("Incorrect username and/or password.")).toBeVisible();

    // Signed in: the first session set up cross-signing, so Element now asks to verify this new device.
    await logIntoElement(page, { ...credentials, password: NEW_PASSWORD });
    await expect(page.getByRole("heading", { name: "Confirm your digital identity" })).toBeVisible();

    // The server agrees, outside the UI too.
    await expect(homeserver.loginUser(credentials.userId, NEW_PASSWORD)).resolves.toBeTruthy();
    await expect(homeserver.loginUser(credentials.userId, OLD_PASSWORD)).rejects.toThrow();
});
