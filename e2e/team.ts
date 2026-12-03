import { expect, type Page } from "@playwright/test";

export function teamPage(page: Page) {
  const saveTeam = page.getByRole("button", { name: "บันทึกทีม", exact: true });
  const starters = page.locator(
    ".squad-rows .squad-token-shell:not(.vacant-squad-token-shell)",
  );
  const captainBadge = page.getByLabel("กัปตัน", { exact: true });
  const viceCaptainBadge = page.getByLabel("รองกัปตัน", { exact: true });
  const viceCaptain = starters.filter({ has: viceCaptainBadge });
  return {
    gameweek: page.getByRole("button", { name: /^GAMEWEEK\s*1$/ }),
    saveTeam,
    starters,
    captainBadge,
    captain: starters.filter({ has: captainBadge }),
    viceCaptain,
    async save() {
      await expect(saveTeam).toBeEnabled();
      await saveTeam.click();
      await expect(
        page.getByText("บันทึกทีมเรียบร้อย", { exact: true }),
      ).toBeVisible();
      await expect(saveTeam).toBeDisabled();
    },
    async promoteViceCaptain() {
      const token = viceCaptain.getByRole("button", { name: /^ดูข้อมูล / });
      const playerLabel = await token.getAttribute("aria-label");
      if (!playerLabel)
        throw new Error("The vice-captain has no player label.");
      const newCaptain = starters.filter({
        has: page.getByRole("button", { name: playerLabel, exact: true }),
      });
      const captainAction = page.getByRole("dialog").getByRole("button", {
        name: "กัปตัน",
        exact: true,
      });
      // The reloaded pitch can be visible before its player actions are ready.
      await expect(async () => {
        if (await captainAction.isVisible()) return;
        await token.tap({ timeout: 2_000 });
        await expect(captainAction).toBeVisible({ timeout: 4_000 });
      }).toPass({ timeout: 25_000 });
      await captainAction.tap();
      await expect(
        newCaptain.getByLabel("กัปตัน", { exact: true }),
      ).toBeVisible();
      return newCaptain;
    },
  };
}

export async function signInAsGuest(page: Page) {
  await page.goto("/team");
  await page
    .getByRole("button", {
      name: "ทดลองเล่นแบบไม่สมัครสมาชิก",
    })
    .click();
  await expect(teamPage(page).gameweek).toBeVisible();
}

export async function saveInitialSquad(page: Page) {
  const team = teamPage(page);
  const autoFill = page.getByRole("button", { name: "จัดตัวอัตโนมัติ" });
  // A click during the Guest navigation can arrive before the editor hydrates.
  await expect(async () => {
    if ((await team.starters.count()) === 11) return;
    await autoFill.click({ timeout: 2_000 });
    await expect(team.starters).toHaveCount(11, { timeout: 4_000 });
  }).toPass({ timeout: 25_000 });
  await team.save();
  await page.reload();
  await expect(team.captain).toHaveCount(1);
  await expect(team.viceCaptain).toHaveCount(1);
}
