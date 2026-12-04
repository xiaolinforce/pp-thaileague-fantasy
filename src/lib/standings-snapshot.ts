import type { LocalizedText } from "./competition-types";

export type StandingsSnapshotRow = {
  name: LocalizedText;
  abbreviation?: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
};

export type StandingsSnapshot = {
  groups: {
    id: string;
    name: LocalizedText | null;
    rows: StandingsSnapshotRow[];
  }[];
};

export class StandingsCatalogError extends Error {
  constructor(
    message: string,
    readonly messageTh: string,
  ) {
    super(message);
  }
}

export const DEFAULT_STANDINGS_COMPETITION = "thai-league-1";
export const FIXTURE_STANDINGS_SEASON = "2026-27";
export const STANDINGS_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isFixtureStandingsSeason(competition: string, season: string) {
  return (
    competition === DEFAULT_STANDINGS_COMPETITION &&
    season === FIXTURE_STANDINGS_SEASON
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function textField(value: unknown, max = 120) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  return trimmed.length <= max ? trimmed : "";
}

function invalid(message: string, messageTh: string): never {
  throw new StandingsCatalogError(message, messageTh);
}

function count(value: unknown, min = 0) {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= min &&
    value <= 9999
    ? value
    : null;
}

export function parseStandingsSnapshot(raw: string): StandingsSnapshot {
  let input: unknown;
  if (typeof raw !== "string" || raw.length > 150_000) {
    invalid(
      "Standings JSON is too large.",
      "ข้อมูล JSON ตารางคะแนนมีขนาดใหญ่เกินไป",
    );
  }
  try {
    input = JSON.parse(raw);
  } catch {
    invalid(
      "Enter valid standings JSON.",
      "กรุณากรอกข้อมูล JSON ตารางคะแนนให้ถูกต้อง",
    );
  }
  if (!isRecord(input) || ("groups" in input && "rows" in input)) {
    invalid(
      "Use rows for one table or groups for multiple tables.",
      "ใช้ rows สำหรับตารางเดียว หรือ groups สำหรับหลายตาราง",
    );
  }
  const groups = "groups" in input ? input.groups : [{ rows: input.rows }];
  if (!Array.isArray(groups) || groups.length < 1 || groups.length > 12) {
    invalid("Enter 1–12 standings tables.", "กรุณากรอกตารางคะแนน 1–12 ตาราง");
  }
  const groupIds = new Set<string>();
  return {
    groups: groups.map((group: unknown, index) => {
      const tableNumber = index + 1;
      if (!isRecord(group)) {
        invalid(
          `Check table ${tableNumber}.`,
          `กรุณาตรวจตารางที่ ${tableNumber}`,
        );
      }
      const id =
        group.id === undefined && groups.length === 1
          ? "table"
          : textField(group.id, 32);
      const th = textField(group.nameTh);
      const en = textField(group.nameEn);
      const needsName =
        groups.length > 1 ||
        group.nameTh !== undefined ||
        group.nameEn !== undefined;
      if (
        !STANDINGS_SLUG_PATTERN.test(id) ||
        groupIds.has(id) ||
        (needsName && (!th || !en))
      ) {
        invalid(
          `Check the unique ID and bilingual name for table ${tableNumber}.`,
          `กรุณาตรวจรหัสที่ไม่ซ้ำและชื่อทั้งสองภาษาของตารางที่ ${tableNumber}`,
        );
      }
      groupIds.add(id);
      return {
        id,
        name: needsName ? { th, en } : null,
        rows: parseTableRows(group.rows, tableNumber),
      };
    }),
  };
}

function parseTableRows(inputRows: unknown, tableNumber: number) {
  if (
    !Array.isArray(inputRows) ||
    inputRows.length < 1 ||
    inputRows.length > 100
  ) {
    invalid(
      `Enter 1–100 teams in table ${tableNumber}.`,
      `กรุณากรอก 1–100 ทีมในตารางที่ ${tableNumber}`,
    );
  }
  const clubNames = new Set<string>();
  return inputRows.map((row: unknown, index: number): StandingsSnapshotRow => {
    const invalidRow = () =>
      invalid(
        `Check the club and totals at rank ${index + 1} in table ${tableNumber}.`,
        `กรุณาตรวจชื่อทีมและตัวเลขที่อันดับ ${index + 1} ในตารางที่ ${tableNumber}`,
      );
    if (!isRecord(row)) return invalidRow();
    const th = textField(row.nameTh);
    const en = textField(row.nameEn);
    const abbreviation = textField(row.abbreviation, 12);
    const key = en.normalize("NFKC").toLowerCase();
    const played = count(row.played);
    const won = count(row.won);
    const drawn = count(row.drawn);
    const lost = count(row.lost);
    const goalsFor = count(row.goalsFor);
    const goalsAgainst = count(row.goalsAgainst);
    const points = count(row.points, -9999);
    if (
      !th ||
      !en ||
      clubNames.has(key) ||
      (row.abbreviation !== undefined && !abbreviation) ||
      played === null ||
      won === null ||
      drawn === null ||
      lost === null ||
      goalsFor === null ||
      goalsAgainst === null ||
      points === null ||
      played !== won + drawn + lost
    )
      return invalidRow();
    clubNames.add(key);
    return {
      name: { th, en },
      ...(abbreviation ? { abbreviation } : {}),
      played,
      won,
      drawn,
      lost,
      goalsFor,
      goalsAgainst,
      points,
    };
  });
}
