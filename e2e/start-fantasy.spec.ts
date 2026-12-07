import { expect, test } from "@playwright/test";

test("Home leads to the full Guest entry and preserves an old sign-in destination", async ({
  page,
}) => {
  await page.goto("/");
  const start = page.getByRole("link", {
    name: "เริ่มเล่นแฟนตาซี",
    exact: true,
  });
  await expect(start).toHaveAttribute("href", "/start-fantasy");
  await start.click();
  await expect(page).toHaveURL(/\/start-fantasy$/);

  await page.goto("/?returnTo=%2Fleagues");
  await expect(page).toHaveURL(/\/start-fantasy\?returnTo=%2Fleagues$/);
  await page
    .getByRole("button", { name: "ทดลองเล่นแบบไม่สมัครสมาชิก" })
    .click();
  await expect(page).toHaveURL(/\/leagues$/);

  await page.goto("/");
  await expect(
    page.getByRole("link", { name: "จัดทีมของฉัน" }),
  ).toHaveAttribute("href", "/team");
});
