import { expect, test } from "@playwright/test";

test("Guests can cancel sign-out and return to an invite when providers are disabled", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("pp-fantasy-analytics", "denied"),
  );
  await page.goto("/start-fantasy?returnTo=%2Fprofile");
  await page
    .getByRole("button", { name: "ทดลองเล่นแบบไม่สมัครสมาชิก" })
    .click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(
    page.getByText("Guest ใช้ชื่อทีมแบบสุ่มและเปลี่ยนไม่ได้"),
  ).toBeVisible();
  await expect(page.getByText(/เปลี่ยนชื่อทีมได้อีก/)).toHaveCount(0);
  await page.getByRole("button", { name: "เปิดเมนูหลัก" }).click();
  await page.getByRole("button", { name: "เปิดเมนูทีม" }).click();
  await page.getByRole("button", { name: "ออกจากระบบ", exact: true }).click();
  const confirmation = page.getByRole("alertdialog");
  await expect(confirmation).toContainText("กลับมาใช้ทีม Guest นี้ไม่ได้");
  await expect(confirmation.getByRole("link")).toHaveAttribute(
    "href",
    "/upgrade",
  );
  await confirmation.getByRole("button", { name: "ยกเลิก" }).click();
  await expect(confirmation).toBeHidden();
  await expect(page.getByRole("button", { name: "เปิดเมนูทีม" })).toBeFocused();

  await page.goto("/upgrade?returnTo=%2Fleagues%3Fjoin%3DABCD2345");
  await expect(page.getByText(/ขณะนี้ยังสมัครสมาชิกไม่ได้/)).toBeVisible();
  await expect(page.getByRole("link", { name: "ย้อนกลับ" })).toHaveAttribute(
    "href",
    "/leagues?join=ABCD2345",
  );
  await expect(
    page.getByRole("link", { name: "กลับไปเล่นแบบ Guest" }),
  ).toHaveAttribute("href", "/team");
  await expect(
    page.getByRole("button", { name: "สมัครด้วยอีเมล" }),
  ).toHaveAccessibleDescription("การสมัครสมาชิกด้วยอีเมลยังไม่เปิดใช้งาน");
});
