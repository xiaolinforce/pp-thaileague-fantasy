import { expect, test } from "@playwright/test";

test("Home leads every visitor through Start playing and preserves an old sign-in destination", async ({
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

  await page.getByRole("button", { name: "เปิดเมนูหลัก" }).click();
  const navigation = page.getByRole("dialog", { name: "เมนูหลัก" });
  const startInMenu = navigation.getByRole("link", {
    name: "เริ่มเล่น",
    exact: true,
  });
  await expect(startInMenu).toHaveAttribute("href", "/start-fantasy");
  await expect(startInMenu).toHaveAttribute("aria-current", "page");
  await navigation.getByRole("button", { name: "ปิดเมนูหลัก" }).click();
  await expect(navigation).toBeHidden();

  await page.goto("/?returnTo=%2Fleagues");
  await expect(page).toHaveURL(/\/start-fantasy\?returnTo=%2Fleagues$/);
  await page
    .getByRole("button", { name: "ทดลองเล่นแบบไม่สมัครสมาชิก" })
    .click();
  await expect(page).toHaveURL(/\/leagues$/);

  await page.goto("/");
  await start.click();
  await expect(page).toHaveURL(/\/team$/);
});
