export const standingsAdminTranslations = {
  จัดการตารางคะแนน: "Manage standings",
  เลือกรายการและฤดูกาลเพื่อแก้ไขตารางหรือจัดการการเผยแพร่:
    "Select a competition and season to edit standings or manage publication.",
  รายการแข่งขัน: "Competition",
  ฤดูกาล: "Season",
  เพิ่มรายการแข่งขัน: "Add competition",
  แก้ไขรายการแข่งขัน: "Edit competition",
  เพิ่มฤดูกาล: "Add season",
  ตั้งค่าฤดูกาล: "Season settings",
  รหัสรายการแข่งขัน: "Competition slug",
  รหัสฤดูกาล: "Season slug",
  "ใช้ตัวอักษรอังกฤษพิมพ์เล็ก ตัวเลข และขีดกลาง เช่น thai-league-2 หรือ 2025-26 รหัสนี้ใช้ในลิงก์":
    "Use lowercase English letters, numbers, and hyphens, such as thai-league-2 or 2025-26. This slug appears in links.",
  ชื่อรายการภาษาไทย: "Thai competition name",
  ชื่อรายการภาษาอังกฤษ: "English competition name",
  ชื่อฤดูกาลที่แสดง: "Season label",
  ฤดูกาลปัจจุบัน: "Current season",
  เผยแพร่บนหน้าตารางคะแนน: "Publish on the standings page",
  เผยแพร่แล้ว: "Published",
  ฉบับร่าง: "Draft",
  เพิ่มฤดูกาลเพื่อเริ่มแก้ไขตารางคะแนน: "Add a season to edit its standings.",
  บันทึกตารางคะแนนก่อนเปิดเผยแพร่หรือตั้งเป็นฤดูกาลปัจจุบัน:
    "Save the standings before publishing or marking the season as current.",
  "หากต้องการยกเลิกการเผยแพร่ ให้ตั้งตารางอื่นเป็นค่าเริ่มต้นก่อน":
    "Choose another default table before unpublishing this season.",
  ตั้งเป็นตารางเริ่มต้น: "Set as default standings",
  ค่าเริ่มต้นหน้าตารางคะแนน: "Default on the standings page",
  "กำลังตั้งค่าตารางเริ่มต้น…": "Setting default standings…",
  บันทึกการตั้งค่าแล้ว: "Settings saved.",
  บันทึกการตั้งค่าตาราง: "Save settings",
  ยกเลิกการตั้งค่าตาราง: "Cancel",
  "กำลังบันทึกการตั้งค่าตาราง…": "Saving settings…",
  บันทึกตารางคะแนนแล้ว: "Standings saved.",
  "บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง": "Could not save. Please try again.",
  ตารางคะแนนของฤดูกาล: "Season standings",
  ตารางที่จะแก้ไข: "Table to edit",
  เพิ่มตาราง: "Add table",
  ตั้งค่าตาราง: "Table settings",
  เลื่อนตารางขึ้น: "Move table up",
  เลื่อนตารางลง: "Move table down",
  นำตารางออก: "Remove table",
  เพิ่มตารางเพื่อเริ่มกรอกคะแนนของฤดูกาล:
    "Add a table to enter standings for the season.",
  "เหตุผลในการแก้ไขตารางคะแนน (ไม่บังคับ)": "Reason for changes (optional)",
  ยกเลิกการแก้ไขฤดูกาล: "Discard season edits",
  บันทึกตารางคะแนนฤดูกาล: "Save season standings",
  "กำลังบันทึกตารางคะแนน…": "Saving standings…",
  ชื่อตารางภาษาไทย: "Thai table name",
  ชื่อตารางภาษาอังกฤษ: "English table name",
  ฤดูกาลสำหรับใช้ผลการแข่งขัน: "Season for fixture results",
  กรอกผลเอง: "Enter results manually",
  "กรอกชื่อทั้งสองภาษา หรือเว้นทั้งสองช่องไว้สำหรับตารางเดียว":
    "Enter names in both languages or leave both blank for a single table.",
  "โหลดข้อมูลการแข่งขันไม่สำเร็จ กรุณาลองอีกครั้ง":
    "Could not load fixture results. Please try again.",
  "กำลังโหลดข้อมูลการแข่งขัน…": "Loading fixture results…",
  ใช้การตั้งค่าตาราง: "Apply table settings",
} as const;

export function standingsHref(
  competition: string,
  season: string | null,
  admin = false,
) {
  const parameters = new URLSearchParams({ competition });
  if (season) parameters.set("season", season);
  return `${admin ? "/admin/fantasy" : ""}/standings?${parameters}`;
}
