export const teamAliasesPath = "/admin/fantasy/live-scores/teams";
export const teamAliasAuditAction = "save_live_score_team_alias";
export const teamAliasEntityType = "live_score_team_alias";

export const aliasCopy = {
  th: {
    title: "ชื่อทีมในแหล่งสกอร์สด",
    description: "จับคู่ชื่อที่แหล่งสกอร์สดใช้กับทีมในโปรแกรมการแข่งขัน",
    manage: "จัดการชื่อทีม",
    history: "ประวัติการแก้ไข",
    provider: "แหล่งสกอร์สด",
    providerName: "ชื่อทีมตามแหล่งข้อมูล",
    team: "ทีมในเว็บไซต์",
    providerTeamId: "รหัสทีมจากแหล่งข้อมูล",
    lookupSlug: "ชื่อที่ใช้ค้นทีมผ่าน API",
    lookupSlugHint:
      "สำหรับ SportScore ใช้ตัวอักษรอังกฤษตัวเล็ก ตัวเลข และขีดกลาง",
    optional: "ไม่บังคับ",
    all: "ทุกแหล่ง",
    search: "ค้นหาชื่อทีมหรือรหัส",
    add: "เพิ่มชื่อทีม",
    edit: "แก้ไขชื่อทีม",
    save: "บันทึกชื่อทีม",
    saving: "กำลังบันทึกชื่อทีม…",
    cancel: "ยกเลิก",
    empty: "ไม่พบชื่อทีมที่ตรงกับตัวกรอง",
    selectProvider: "เลือกแหล่งสกอร์สด",
    selectTeam: "เลือกทีมในเว็บไซต์",
    saved: "บันทึกชื่อทีมแล้ว การเปลี่ยนแปลงมีผลเมื่อโหลดหน้าโปรแกรมใหม่",
    invalid: "ตรวจสอบแหล่งข้อมูล ทีม ชื่อ และรูปแบบรหัส แล้วลองอีกครั้ง",
    conflict:
      "มีผู้แก้ไขรายการนี้แล้ว ปิดหน้าต่างและเปิดรายการอีกครั้งเพื่อดูค่าล่าสุด",
    duplicate:
      "ชื่อทีมนี้หรือรหัสนี้มีอยู่แล้วในแหล่งเดียวกัน ตรวจสอบว่าเชื่อมกับทีมใดก่อนบันทึก",
    failed: "บันทึกชื่อทีมไม่สำเร็จ กรุณาลองอีกครั้ง",
    noHistory: "ยังไม่มีการแก้ไขชื่อทีมผ่านหน้าแอดมิน",
    before: "ก่อนแก้ไข",
    after: "หลังแก้ไข",
    created: "เพิ่มชื่อใหม่",
    actor: "ผู้ดำเนินการ",
  },
  en: {
    title: "Live score team names",
    description:
      "Match the names live score providers use to teams in the fixture calendars.",
    manage: "Manage team names",
    history: "Edit history",
    provider: "Live score source",
    providerName: "Team name from the provider",
    team: "Team on the site",
    providerTeamId: "Provider team ID",
    lookupSlug: "API team lookup slug",
    lookupSlugHint:
      "For SportScore, use lowercase letters, numbers, and hyphens.",
    optional: "optional",
    all: "All sources",
    search: "Search team names or IDs",
    add: "Add team name",
    edit: "Edit team name",
    save: "Save team name",
    saving: "Saving team name…",
    cancel: "Cancel",
    empty: "No team names match these filters.",
    selectProvider: "Choose a live score source",
    selectTeam: "Choose a team on the site",
    saved: "Team name saved. Fixture calendars use it when reloaded.",
    invalid: "Check the source, team, name, and ID format and try again.",
    conflict:
      "Someone else edited this entry. Close and reopen it to see the latest values.",
    duplicate:
      "This team name or ID already exists for the same provider. Check which team it links to before saving.",
    failed: "Could not save the team name. Please try again.",
    noHistory: "No team names have been edited in the admin yet.",
    before: "Before",
    after: "After",
    created: "New entry",
    actor: "Changed by",
  },
} as const;
