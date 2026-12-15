import { expect, test } from "@playwright/test";

for (const [path, trigger, action] of [
  ["/news", /Search news/, "Search"],
  ["/standings", /Choose a league table/, "Show table"],
] as const) {
  test(`${path} keeps the sheet action above pending consent`, async ({
    page,
    context,
    baseURL,
  }) => {
    await context.addCookies([
      { name: "thai-fantasy-language", value: "en", url: baseURL },
    ]);
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(path);
    const consent = page.getByRole("complementary", {
      name: "Analytics cookies",
    });
    await expect(consent).toBeVisible();
    const opener = page.getByRole("button", { name: trigger });
    await opener.click();
    const sheet = page.getByRole("dialog");
    await sheet
      .getByRole("button", { name: action, exact: true })
      .click({ trial: true });
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(opener).toBeFocused();
    await expect(consent).toBeVisible();
  });
}

test("desktop privacy controls clear the sidebar", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() =>
    localStorage.setItem("pp-fantasy-analytics", "denied"),
  );
  await page.goto("/privacy");
  await page.getByRole("button", { name: "ตั้งค่าคุกกี้วิเคราะห์" }).click();
  await expect(
    page.getByRole("complementary", { name: "คุกกี้วิเคราะห์" }),
  ).toBeVisible();
});

test("an unmatched path returns a Thai 404 with a way home", async ({
  page,
}) => {
  const response = await page.goto("/missing-public-page");
  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { name: "ไม่พบหน้านี้" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "กลับหน้าหลัก" }),
  ).toHaveAttribute("href", "/");
});
