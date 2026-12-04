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
  เพิ่มฤดูกาลเพื่อเริ่มนำเข้าตารางคะแนน: "Add a season to import a table.",
  นำเข้าตารางคะแนนก่อนเปิดเผยแพร่หรือตั้งเป็นฤดูกาลปัจจุบัน:
    "Import a table before publishing or setting the season as current.",
  "หากต้องการเปลี่ยนฤดูกาลปัจจุบันของไทยลีก 1 ให้ตั้งค่าฤดูกาลอื่นเป็นปัจจุบัน":
    "To change the current Thai League 1 season, mark another season as current.",
  บันทึกการตั้งค่าแล้ว: "Settings saved.",
  บันทึกการตั้งค่าตาราง: "Save settings",
  ยกเลิกการตั้งค่าตาราง: "Cancel",
  "กำลังบันทึกการตั้งค่าตาราง…": "Saving settings…",
  บันทึกตารางคะแนนแล้ว: "Standings saved.",
  "บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง": "Could not save. Please try again.",
  นำเข้าตารางคะแนน: "Import standings",
  จำนวนตาราง: "Tables",
  จำนวนทีมรวมทุกตาราง: "Teams across all tables",
  ยังไม่มีข้อมูลตารางคะแนน: "No standings have been imported.",
  "ข้อมูลตารางคะแนน (JSON)": "Standings data (JSON)",
  "ใช้ rows สำหรับตารางเดียว หรือ groups สำหรับหลายตาราง โดยเรียงทีมตามอันดับในแต่ละตาราง":
    "Use rows for one table or groups for multiple tables. List teams in rank order in each table.",
  "ตัวอย่าง JSON สำหรับตารางเดียว": "Single-table JSON example",
  "ตัวอย่าง JSON สำหรับหลายตาราง": "Multiple-table JSON example",
  ตรวจและบันทึกตาราง: "Validate and save standings",
  ยืนยันการแทนที่ตารางคะแนน: "Confirm standings replacement",
  แทนที่ตารางทั้งหมด: "Replace all tables",
  กลับไปแก้ไขข้อมูลตาราง: "Back to editing",
  "กำลังบันทึกตารางคะแนน…": "Saving standings…",
  ข้อมูลที่ผ่านการตรวจสอบจะแทนที่ตารางทั้งหมดของรายการและฤดูกาลที่เลือก:
    "The submitted data will replace every table for this competition and season after validation.",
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
