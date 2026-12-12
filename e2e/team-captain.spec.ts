import { expect, test } from "@playwright/test";
import { getQaDatabase } from "./database.ts";
import { getGuestTeam } from "./guest.ts";
import { saveInitialSquad, signInAsGuest, teamPage } from "./team.ts";

test("saves a new captain for Gameweek 1 on mobile", async ({ page }) => {
  await signInAsGuest(page);
  const purchaseGuidance = page.getByText(
    "ซื้อนักเตะจากตลาดนักเตะให้ครบ 15 คนแล้วจัด 11 ตัวจริงลงสนามกันเลย",
    { exact: true },
  );
  const guestReminder = page.getByText(
    "ทดลองเล่นได้ก่อนแต่แนะนำให้สมัครสมาชิกเพื่อป้องกันประวัติการเล่นสูญหาย",
    { exact: true },
  );
  await expect(purchaseGuidance).toBeVisible();
  await expect(guestReminder).toBeVisible();
  await saveInitialSquad(page);
  await expect(purchaseGuidance).toHaveCount(0);
  await expect(guestReminder).toBeVisible();

  const team = teamPage(page);
  const newCaptain = await team.promoteViceCaptain();
  await team.save();
  await page.reload();

  await expect(team.gameweek).toBeVisible();
  await expect(newCaptain.getByLabel("กัปตัน", { exact: true })).toBeVisible();
  await expect(team.captain).toHaveCount(1);
});

test("rejects a captain change submitted from a page opened before the deadline", async ({
  page,
}) => {
  await signInAsGuest(page);
  await saveInitialSquad(page);

  const team = teamPage(page);
  const savedCaptain = team.captain.getByRole("button", { name: /^ดูข้อมูล / });
  const playerLabel = await savedCaptain.getAttribute("aria-label");
  if (!playerLabel) throw new Error("The saved captain has no player label.");
  await team.promoteViceCaptain();
  await expect(team.saveTeam).toBeEnabled();

  const { query } = await getQaDatabase();
  const guest = await getGuestTeam(page, query);
  const [expired] = await query`
    update fantasy_gameweeks
    set deadline_at = now() - interval '1 second'
    where id = ${guest.gameweek_id}
      and status = 'open'
      and deadline_at > now()
    returning id
  `;
  if (!expired) throw new Error("Gameweek 1 was already closed.");

  try {
    await team.saveTeam.click();
    await expect(
      page.getByText("เลย Deadline ของ Gameweek นี้แล้ว", { exact: true }),
    ).toBeVisible();

    page.once("dialog", (dialog) => dialog.accept());
    await page.reload();
    await expect(team.saveTeam).toBeDisabled();
    await expect(
      team.captain.getByRole("button", {
        name: playerLabel,
        exact: true,
      }),
    ).toBeVisible();
  } finally {
    await query`
      update fantasy_gameweeks
      set deadline_at = ${guest.deadline_at}
      where id = ${guest.gameweek_id}
    `;
  }
});
