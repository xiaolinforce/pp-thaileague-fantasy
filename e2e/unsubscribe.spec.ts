import { expect, test } from "@playwright/test";

test("a query parameter cannot confirm an unsubscribe", async ({ page }) => {
  for (const query of ["done=1", "token=wrong&token=duplicate&done=1"]) {
    await page.goto(`/email/unsubscribe?${query}`);
    await expect(page.getByText(/ลิงก์นี้ไม่ถูกต้อง/)).toBeVisible();
    await expect(page.getByText(/This link is invalid/)).toBeVisible();
    await expect(page.getByText(/ยกเลิกแล้ว/)).toHaveCount(0);
    await expect(page.locator("main form")).toHaveCount(0);
  }
});
