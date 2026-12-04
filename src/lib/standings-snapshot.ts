import type { ClubColorPalette, LocalizedText } from "./competition-types";
import type {
  StandingCounts,
  StandingZone,
} from "./fantasy/competition-standings";

export type StandingsSnapshotRow = {
  id?: string;
  entryId?: string;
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

export type StandingsSnapshotTable = {
  id: string;
  name: LocalizedText | null;
  fixtureSeasonId?: string;
  throughMatchweek?: number | null;
  zones?: StandingZone[];
  rows: StandingsSnapshotRow[];
};

export type StandingsSnapshot = { groups: StandingsSnapshotTable[] };

export function standingsSnapshotRowId(
  row: StandingsSnapshotRow,
  index: number,
) {
  return row.id ?? row.entryId ?? `row-${index + 1}`;
}

export type StandingsEditorRow = StandingCounts & {
  id: string;
  entryId?: string;
  name: LocalizedText;
  abbreviation?: string;
};

export type StandingsEditorTable = Omit<
  StandingsSnapshotTable,
  "throughMatchweek" | "zones" | "rows"
> & {
  throughMatchweek: number | null;
  zones: StandingZone[];
  rows: StandingsEditorRow[];
};

export type StandingsFixtureData = {
  rows: StandingsEditorRow[];
  throughMatchweek: number | null;
  resultCount: number;
  clubs: { entryId: string; name: LocalizedText; colors: ClubColorPalette }[];
};

export class StandingsCatalogError extends Error {
  constructor(
    message: string,
    readonly messageTh: string,
  ) {
    super(message);
  }
}

export const STANDINGS_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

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
  try {
    input = typeof raw === "string" ? JSON.parse(raw) : null;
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
  if (!Array.isArray(groups) || groups.length === 0) {
    invalid(
      "Enter at least one standings table.",
      "กรุณากรอกตารางคะแนนอย่างน้อยหนึ่งตาราง",
    );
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
