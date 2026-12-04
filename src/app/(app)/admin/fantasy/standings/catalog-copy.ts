export const standingsAdminTranslations = {
  จัดการตารางคะแนน: "Manage standings",
  เลือกรายการและฤดูกาลเพื่อแก้ไขตารางหรือจัดการการเผยแพร่:
    "Select a competition and season to edit its table or manage publication.",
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
  อัปเดตล่าสุด: "Last updated",
  จำนวนทีมในตาราง: "Teams in the table",
  ยังไม่มีข้อมูลตารางคะแนน: "No standings have been imported.",
  ลิงก์แหล่งข้อมูล: "Source URL",
  เปิดแหล่งข้อมูล: "Open source",
  "ข้อมูลตารางคะแนน (JSON)": "Standings data (JSON)",
  วางข้อมูลครบทุกทีมในแต่ละกลุ่มตามลำดับอันดับที่แสดงในแหล่งข้อมูล:
    "Paste every team in each group in the rank order shown by the source.",
  "ดูตัวอย่าง JSON สำหรับตารางเดียว": "View a single-table JSON example",
  "สำหรับรายการที่มีหลายตาราง ให้เพิ่มแต่ละกลุ่มใน groups และระบุ id, nameTh และ nameEn ของกลุ่ม":
    "For competitions with multiple tables, add each group to groups and specify its id, nameTh, and nameEn.",
  ตรวจและบันทึกตาราง: "Validate and save table",
  ยืนยันการบันทึกตาราง: "Confirm table save",
  ยืนยันการแทนที่ตาราง: "Replace table",
  กลับไปแก้ไขข้อมูลตาราง: "Back to editing",
  "กำลังบันทึกตารางคะแนน…": "Saving standings…",
  ข้อมูลที่ส่งจะแทนที่ตารางเดิมทั้งชุดเมื่อผ่านการตรวจสอบ:
    "The submitted data will replace the entire table after validation.",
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
