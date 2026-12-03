import { expect, test } from "@playwright/test";

test("saves a new captain for Gameweek 1 on mobile", async ({ page }) => {
  const gameweek = page.getByRole("button", { name: /^GAMEWEEK\s*1$/ });
  const saveTeam = page.getByRole("button", { name: "บันทึกทีม", exact: true });
  const starters = page.locator(".squad-rows .squad-token-shell");
  const captainBadge = page.getByLabel("กัปตัน", { exact: true });
  const viceCaptainBadge = page.getByLabel("รองกัปตัน", { exact: true });

  await test.step("Sign in as a Guest and save the initial squad", async () => {
    await page.goto("/team");
    await page
      .getByRole("button", { name: "ทดลองเล่นแบบไม่สมัครสมาชิก" })
      .click();
    await expect(gameweek).toBeVisible();
    await page.getByRole("button", { name: "จัดตัวอัตโนมัติ" }).click();
    await expect(starters).toHaveCount(11);
    await saveTeam.click();
    await expect(
      page.getByText("บันทึกทีมเรียบร้อย", { exact: true }),
    ).toBeVisible();
    await expect(saveTeam).toBeDisabled();
    await page.reload();
    await expect(starters.filter({ has: captainBadge })).toHaveCount(1);
    await expect(starters.filter({ has: viceCaptainBadge })).toHaveCount(1);
  });

  const viceCaptainToken = starters
    .filter({ has: viceCaptainBadge })
    .getByRole("button", { name: /^ดูข้อมูล / });
  const playerLabel = await viceCaptainToken.getAttribute("aria-label");
  if (!playerLabel) throw new Error("The vice-captain has no player label.");

  const newCaptain = starters.filter({
    has: page.getByRole("button", { name: playerLabel, exact: true }),
  });

  await test.step("Promote the vice-captain and save the change", async () => {
    await viceCaptainToken.click();
    await page
      .getByRole("dialog")
      .getByRole("button", {
        name: "กัปตัน",
        exact: true,
      })
      .click();
    await expect(
      newCaptain.getByLabel("กัปตัน", { exact: true }),
    ).toBeVisible();
    await saveTeam.click();
    await expect(
      page.getByText("บันทึกทีมเรียบร้อย", { exact: true }),
    ).toBeVisible();
    await expect(saveTeam).toBeDisabled();
  });

  await test.step("Reload and verify the saved captain", async () => {
    await page.reload();
    await expect(gameweek).toBeVisible();
    await expect(
      newCaptain.getByLabel("กัปตัน", { exact: true }),
    ).toBeVisible();
    await expect(starters.filter({ has: captainBadge })).toHaveCount(1);
  });
});
