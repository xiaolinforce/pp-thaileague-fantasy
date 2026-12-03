/**
 * Deterministic Thai League table rules shared by the public standings page,
 * the admin editor, and the server action that persists manual corrections.
 */

export type StandingCounts = {
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  pointsAdjustment: number;
};

export type StandingEntryInput = StandingCounts & { entryId: string };

export const STANDING_ZONE_COLORS = [
  { value: "green", th: "สีเขียว", en: "Green" },
  { value: "light-green", th: "สีเขียวอ่อน", en: "Light green" },
  { value: "yellow", th: "สีเหลือง", en: "Yellow" },
  { value: "red", th: "สีแดง", en: "Red" },
] as const;

export type StandingZoneColor = (typeof STANDING_ZONE_COLORS)[number]["value"];

export type StandingZone = {
  positions: number[];
  labelTh: string;
  labelEn: string;
  color: StandingZoneColor;
};

type SeasonStandingZones = {
  standingsZones: StandingZone[] | null;
  continentalPlaces: number;
  relegationPlaces: number;
};

export type StandingsSubmission = {
  throughMatchweek: number | null;
  zones: StandingZone[];
  /** Ordered from first to last place; the order is the stored position. */
  rows: StandingEntryInput[];
};

export type MatchResult = {
  homeEntryId: string;
  awayEntryId: string;
  homeScore: number;
  awayScore: number;
};

export type FormResult = "W" | "D" | "L";

export const STANDING_ZONE_LABEL_LIMIT = 80;

export const STANDING_LIMITS = {
  matches: 99,
  goals: 999,
  adjustment: 99,
  matchweek: 99,
} as const;

export const EMPTY_STANDING_COUNTS: StandingCounts = {
  won: 0,
  drawn: 0,
  lost: 0,
  goalsFor: 0,
  goalsAgainst: 0,
  pointsAdjustment: 0,
};

export function deriveStanding(counts: StandingCounts) {
  return {
    played: counts.won + counts.drawn + counts.lost,
    points: counts.won * 3 + counts.drawn + counts.pointsAdjustment,
    goalDifference: counts.goalsFor - counts.goalsAgainst,
  };
}

/**
 * Suggested order: points, goal difference, then goals scored. Thai League
 * breaks remaining ties on head-to-head records, so admins may still reorder.
 */
export function compareStandings(a: StandingCounts, b: StandingCounts) {
  const left = deriveStanding(a);
  const right = deriveStanding(b);
  return (
    right.points - left.points ||
    right.goalDifference - left.goalDifference ||
    b.goalsFor - a.goalsFor
  );
}

/** Builds counts for each entry from completed fixture scores. */
export function standingsFromResults(
  entryIds: readonly string[],
  results: readonly MatchResult[],
) {
  const table = new Map<string, StandingCounts>(
    entryIds.map((id) => [id, { ...EMPTY_STANDING_COUNTS }]),
  );
  for (const result of results) {
    const home = table.get(result.homeEntryId);
    const away = table.get(result.awayEntryId);
    if (!home || !away) continue;
    home.goalsFor += result.homeScore;
    home.goalsAgainst += result.awayScore;
    away.goalsFor += result.awayScore;
    away.goalsAgainst += result.homeScore;
    if (result.homeScore > result.awayScore) {
      home.won += 1;
      away.lost += 1;
    } else if (result.homeScore < result.awayScore) {
      away.won += 1;
      home.lost += 1;
    } else {
      home.drawn += 1;
      away.drawn += 1;
    }
  }
  return table;
}

/** Latest results first, at most `limit`; `results` must be chronological. */
export function recentForm(
  entryId: string,
  results: readonly MatchResult[],
  limit = 5,
): FormResult[] {
  const form: FormResult[] = [];
  for (let index = results.length - 1; index >= 0; index -= 1) {
    const result = results[index];
    const isHome = result.homeEntryId === entryId;
    if (!isHome && result.awayEntryId !== entryId) continue;
    const scored = isHome ? result.homeScore : result.awayScore;
    const conceded = isHome ? result.awayScore : result.homeScore;
    form.push(scored > conceded ? "W" : scored < conceded ? "L" : "D");
    if (form.length === limit) break;
  }
  return form;
}

export type StandingsValidationError = { th: string; en: string };

function isWholeNumber(value: unknown, min: number, max: number) {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max
  );
}

export function validateStandingsZones(
  zones: readonly StandingZone[],
  clubCount: number,
): StandingsValidationError | null {
  const invalidPositions = {
    th: `แต่ละกลุ่มต้องมีอันดับเป็นจำนวนเต็ม 1–${clubCount}`,
    en: `Each group needs one or more whole-number ranks from 1 to ${clubCount}.`,
  };
  if (!Array.isArray(zones) || zones.length > clubCount)
    return invalidPositions;

  const seen = new Set<number>();
  for (const zone of zones) {
    if (
      !Array.isArray(zone?.positions) ||
      zone.positions.length === 0 ||
      zone.positions.length > clubCount
    )
      return invalidPositions;
    for (const position of zone.positions) {
      if (!isWholeNumber(position, 1, clubCount)) return invalidPositions;
      if (seen.has(position))
        return {
          th: `อันดับ ${position} ถูกระบุซ้ำ แต่ละอันดับอยู่ได้หนึ่งกลุ่ม`,
          en: `Rank ${position} is listed more than once. Each rank can belong to one group.`,
        };
      seen.add(position);
    }
    if (!STANDING_ZONE_COLORS.some(({ value }) => value === zone.color))
      return {
        th: "เลือกสีจากรายการสำหรับแต่ละกลุ่ม",
        en: "Choose a color from the list for each group.",
      };
    if (
      typeof zone.labelTh !== "string" ||
      !zone.labelTh.trim() ||
      typeof zone.labelEn !== "string" ||
      zone.labelTh.trim().length > STANDING_ZONE_LABEL_LIMIT ||
      zone.labelEn.trim().length > STANDING_ZONE_LABEL_LIMIT
    )
      return {
        th: `กรอกข้อความภาษาไทย และใช้ข้อความไม่เกิน ${STANDING_ZONE_LABEL_LIMIT} อักขระต่อภาษา`,
        en: `Enter a Thai label and use up to ${STANDING_ZONE_LABEL_LIMIT} characters per language.`,
      };
  }
  return null;
}

/** Keeps existing top/bottom settings effective until explicit groups are saved. */
export function resolveStandingsZones(
  { standingsZones, continentalPlaces, relegationPlaces }: SeasonStandingZones,
  positionCount: number,
): StandingZone[] {
  if (standingsZones !== null) return standingsZones;
  if (continentalPlaces + relegationPlaces > positionCount) return [];

  const zones: StandingZone[] = [];
  if (continentalPlaces > 0) {
    zones.push({
      positions: Array.from(
        { length: continentalPlaces },
        (_, index) => index + 1,
      ),
      labelTh: "พื้นที่โควตาบอลทวีป",
      labelEn: "Continental qualification zone",
      color: "green",
    });
  }
  if (relegationPlaces > 0) {
    zones.push({
      positions: Array.from(
        { length: relegationPlaces },
        (_, index) => positionCount - relegationPlaces + index + 1,
      ),
      labelTh: "โซนตกชั้น",
      labelEn: "Relegation zone",
      color: "red",
    });
  }
  return zones;
}

/**
 * Validates a submitted table against the season's active entries read from
 * fresh database state. Returns the first problem, or null when valid.
 */
export function validateStandingsSubmission(
  submission: StandingsSubmission,
  activeEntryIds: readonly string[],
): StandingsValidationError | null {
  const zoneProblem = validateStandingsZones(
    submission.zones,
    activeEntryIds.length,
  );
  if (zoneProblem) return zoneProblem;
  if (
    submission.throughMatchweek !== null &&
    !isWholeNumber(submission.throughMatchweek, 1, STANDING_LIMITS.matchweek)
  )
    return {
      th: `นัดล่าสุดต้องเป็นจำนวนเต็ม 1–${STANDING_LIMITS.matchweek} หรือเว้นว่าง`,
      en: `The latest matchweek must be a whole number from 1 to ${STANDING_LIMITS.matchweek}, or blank.`,
    };
  const active = new Set(activeEntryIds);
  const seen = new Set<string>();
  for (const row of submission.rows) {
    if (!active.has(row.entryId))
      return {
        th: "พบทีมที่ไม่ได้อยู่ในฤดูกาลนี้ กรุณาโหลดหน้าใหม่",
        en: "A club is not part of this season. Reload the page.",
      };
    if (seen.has(row.entryId))
      return {
        th: "มีทีมซ้ำในตาราง กรุณาโหลดหน้าใหม่",
        en: "A club appears more than once. Reload the page.",
      };
    seen.add(row.entryId);
    const counts = [row.won, row.drawn, row.lost];
    if (!counts.every((v) => isWholeNumber(v, 0, STANDING_LIMITS.matches)))
      return {
        th: `ชนะ เสมอ แพ้ ต้องเป็นจำนวนเต็ม 0–${STANDING_LIMITS.matches}`,
        en: `Won, drawn and lost must be whole numbers from 0 to ${STANDING_LIMITS.matches}.`,
      };
    if (row.won + row.drawn + row.lost > STANDING_LIMITS.matches)
      return {
        th: `จำนวนนัดที่แข่งต้องไม่เกิน ${STANDING_LIMITS.matches}`,
        en: `Matches played cannot exceed ${STANDING_LIMITS.matches}.`,
      };
    if (
      !isWholeNumber(row.goalsFor, 0, STANDING_LIMITS.goals) ||
      !isWholeNumber(row.goalsAgainst, 0, STANDING_LIMITS.goals)
    )
      return {
        th: `ประตูได้และประตูเสียต้องเป็นจำนวนเต็ม 0–${STANDING_LIMITS.goals}`,
        en: `Goals for and against must be whole numbers from 0 to ${STANDING_LIMITS.goals}.`,
      };
    if (
      !isWholeNumber(
        row.pointsAdjustment,
        -STANDING_LIMITS.adjustment,
        STANDING_LIMITS.adjustment,
      )
    )
      return {
        th: `คะแนนปรับต้องเป็นจำนวนเต็ม −${STANDING_LIMITS.adjustment} ถึง ${STANDING_LIMITS.adjustment}`,
        en: `Point adjustments must be whole numbers from −${STANDING_LIMITS.adjustment} to ${STANDING_LIMITS.adjustment}.`,
      };
  }
  if (seen.size !== active.size)
    return {
      th: "ตารางต้องมีครบทุกทีมในฤดูกาล กรุณาโหลดหน้าใหม่",
      en: "The table must include every club in the season. Reload the page.",
    };
  return null;
}
