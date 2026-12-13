import { footballFlagCodes } from "./football-flags";
import { isPublicHttpUrl } from "./http-url";

export const thaiFootballStatuses = [
  ["scheduled", "ตามกำหนด"],
  ["live", "กำลังแข่งขัน"],
  ["finished", "จบการแข่งขัน"],
  ["postponed", "เลื่อนการแข่งขัน"],
  ["cancelled", "ยกเลิกการแข่งขัน"],
] as const;

type Status = (typeof thaiFootballStatuses)[number][0];
type TeamKind = "club" | "national";
const flags: ReadonlySet<string> = new Set(footballFlagCodes);
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const dateFormat = /^\d{4}-\d{2}-\d{2}$/;

export class MatchInputError extends Error {}

export function validMatchUuid(value: string) {
  return uuid.test(value);
}

export const thaiFootballTeamSides = ["home", "away"] as const;
type TeamSide = (typeof thaiFootballTeamSides)[number];

export const externalTeamConflict = "มีทีมนี้อยู่แล้ว กรุณาเลือกทีมจากรายการ";
export const externalTeamChanged =
  "ข้อมูลทีมเปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุดก่อนบันทึก";
export const externalTeamShortNamesRequired =
  "กรุณากรอกชื่อสั้นของทีมทั้งภาษาไทยและอังกฤษ";

function readField(form: FormData, name: string, max = 160) {
  const value = form.get(name);
  if (value === null) return null;
  if (typeof value !== "string" || value.length > max || value.includes("\0"))
    throw new MatchInputError("กรุณาตรวจสอบความยาวของข้อมูล");
  return value.trim() || null;
}

export function parseExternalTeamShortNames(form: FormData, side: TeamSide) {
  const thaiField = `${side}ShortNameTh`;
  const englishField = `${side}ShortNameEn`;
  const submitted = form.has(thaiField) || form.has(englishField);
  const revision = readField(form, `${side}ExternalTeamRevision`);
  if (
    revision &&
    (!/^\d{1,10}$/.test(revision) || Number(revision) > 2147483647)
  )
    throw new MatchInputError(externalTeamChanged);
  return {
    submitted,
    revision: revision ? Number(revision) : null,
    shortNameTh: readField(form, thaiField, 80),
    shortNameEn: readField(form, englishField, 80),
  };
}

export function requireExternalTeamShortNames({
  shortNameTh,
  shortNameEn,
}: {
  shortNameTh: string | null;
  shortNameEn: string | null;
}) {
  const th = shortNameTh?.trim();
  const en = shortNameEn?.trim();
  if (!th || !en) throw new MatchInputError(externalTeamShortNamesRequired);
  return { shortNameTh: th, shortNameEn: en };
}

export function parseThaiFootballForm(form: FormData) {
  const field = (name: string, max?: number) => readField(form, name, max);

  function team(side: TeamSide): {
    name: string | null;
    nameEn: string | null;
    kind: TeamKind;
    countryCode: string;
    clubId: string | null;
    externalTeamId: string | null;
  } {
    const name = field(`${side}Name`);
    const nameEn = field(`${side}NameEn`);
    const kind = field(`${side}Kind`);
    const countryCode = field(`${side}CountryCode`) ?? "";
    const clubId = field(`${side}ClubId`);
    const externalTeamId =
      field(`${side}ExternalTeamId`)?.toLowerCase() ?? null;
    if (
      (kind !== "club" && kind !== "national") ||
      !flags.has(countryCode) ||
      (!name && !nameEn && !clubId && !externalTeamId) ||
      (externalTeamId && (clubId || !validMatchUuid(externalTeamId))) ||
      (clubId &&
        (kind !== "club" || countryCode !== "th" || !validMatchUuid(clubId)))
    )
      throw new MatchInputError(
        "กรุณาตรวจสอบชื่อทีม ประเภททีม ประเทศ และสโมสรไทยลีก",
      );
    return { name, nameEn, kind, countryCode, clubId, externalTeamId };
  }

  function score(name: string) {
    const value = field(name);
    if (value === null) return null;
    if (!/^\d{1,2}$/.test(value))
      throw new MatchInputError("กรุณากรอกสกอร์เป็นจำนวนเต็มตั้งแต่ 0 ถึง 99");
    return Number(value);
  }

  const matchDate = field("matchDate") ?? "";
  const kickoffTime = field("kickoffTime");
  const date = new Date(`${matchDate}T00:00:00Z`);
  if (
    !dateFormat.test(matchDate) ||
    !Number.isFinite(+date) ||
    date.toISOString().slice(0, 10) !== matchDate ||
    matchDate.startsWith("0000")
  )
    throw new MatchInputError("กรุณาระบุวันที่แข่งขัน");
  if (kickoffTime && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(kickoffTime))
    throw new MatchInputError("กรุณาตรวจสอบเวลาแข่งขัน");

  const status = field("status") as Status;
  if (!thaiFootballStatuses.some(([key]) => key === status))
    throw new MatchInputError("กรุณาเลือกสถานะการแข่งขัน");
  const competition = field("competition");
  if (!competition) throw new MatchInputError("กรุณาระบุชื่อรายการแข่งขัน");

  const home = team("home");
  const away = team("away");
  if (
    (home.clubId && home.clubId === away.clubId) ||
    (home.externalTeamId && home.externalTeamId === away.externalTeamId)
  )
    throw new MatchInputError("กรุณาเลือกคนละทีม");

  const homeScore = score("homeScore");
  const awayScore = score("awayScore");
  const homePenalties = score("homePenalties");
  const awayPenalties = score("awayPenalties");
  if (status === "finished" && (homeScore === null || awayScore === null))
    throw new MatchInputError("กรุณาระบุผลการแข่งขันทั้งสองทีม");
  if (
    status !== "finished" &&
    [homeScore, awayScore, homePenalties, awayPenalties].some(
      (value) => value !== null,
    )
  )
    throw new MatchInputError("กรุณาใช้สถานะจบการแข่งขันเพื่อบันทึกผล");
  if (
    (homePenalties !== null || awayPenalties !== null) &&
    (homePenalties === null ||
      awayPenalties === null ||
      homePenalties === awayPenalties)
  )
    throw new MatchInputError("กรุณาตรวจสอบผลดวลจุดโทษ");

  function link(name: string, message: string) {
    const value = field(name, 2048);
    if (value && !isPublicHttpUrl(value)) throw new MatchInputError(message);
    return value;
  }

  const sourceUrl = link(
    "sourceUrl",
    "กรุณาระบุลิงก์แหล่งข้อมูลที่ขึ้นต้นด้วย https:// หรือ http://",
  );
  const highlightUrl = link(
    "highlightUrl",
    "กรุณาระบุลิงก์ไฮไลท์ที่ขึ้นต้นด้วย https:// หรือ http://",
  );

  return {
    matchDate,
    kickoffTime,
    status,
    competition,
    competitionEn: field("competitionEn"),
    round: field("round"),
    roundEn: field("roundEn"),
    venue: field("venue"),
    venueEn: field("venueEn"),
    homeName: home.name,
    homeNameEn: home.nameEn,
    homeKind: home.kind,
    homeCountryCode: home.countryCode,
    homeClubId: home.clubId,
    homeExternalTeamId: home.externalTeamId,
    awayName: away.name,
    awayNameEn: away.nameEn,
    awayKind: away.kind,
    awayCountryCode: away.countryCode,
    awayClubId: away.clubId,
    awayExternalTeamId: away.externalTeamId,
    homeScore,
    awayScore,
    homePenalties,
    awayPenalties,
    sourceUrl,
    highlightUrl,
  };
}
