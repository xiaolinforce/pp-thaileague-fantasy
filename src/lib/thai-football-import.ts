import type { thaiFootballMatches } from "../db/schema";
import {
  MatchInputError,
  parseThaiFootballForm,
  validMatchUuid,
} from "./thai-football-form";

export const THAI_FOOTBALL_IMPORT_MAX_BYTES = 500 * 1024;
export const THAI_FOOTBALL_IMPORT_MAX_ROWS = 300;

export const thaiFootballImportMessages = {
  empty: "กรุณาวาง JSON หรือเลือกไฟล์ JSON",
  tooLarge: "ไฟล์ JSON ต้องมีขนาดไม่เกิน 500 KB",
  invalidJson: "รูปแบบ JSON ไม่ถูกต้อง",
  invalidList: "กรุณาระบุรายการแมตช์ในรูปแบบ JSON array",
  tooManyRows: "นำเข้าได้ครั้งละไม่เกิน 300 แมตช์",
  invalidRow: "แมตช์ต้องเป็นออบเจ็กต์ JSON",
  unknownField: "ไม่รู้จักชื่อช่องข้อมูลนี้",
  invalidField: "ประเภทข้อมูลของช่องนี้ไม่ถูกต้อง",
  invalidKey: "กรุณาใช้ sourceKey ในรูปแบบ ผู้จัด:รหัสแมตช์",
  invalidId: "matchId ต้องเป็นรหัสแมตช์ที่ถูกต้อง",
  missingId: "ไม่พบแมตช์ที่ระบุด้วย matchId",
  mismatchedId: "sourceKey และ matchId อ้างถึงคนละแมตช์",
  existingKey: "แมตช์นี้ใช้ sourceKey อื่นอยู่แล้ว",
  missingClub: "ไม่พบรหัสสโมสรไทยลีกที่ระบุ",
  ambiguous: "พบแมตช์ที่อาจซ้ำ กรุณาระบุ matchId",
  conflicting: "รายการใน JSON อ้างถึงแมตช์เดียวกันแต่ข้อมูลต่างกัน",
  stale: "ข้อมูลเปลี่ยนหลังตรวจรายการ กรุณาตรวจอีกครั้ง",
  failed: "การนำเข้าไม่สำเร็จ กรุณาลองใหม่อีกครั้ง",
} as const;

type Match = typeof thaiFootballMatches.$inferSelect;
export type ImportMatchValues = Omit<
  Match,
  "id" | "revision" | "createdAt" | "updatedAt"
>;

const textFields = [
  "matchDate",
  "kickoffTime",
  "status",
  "competition",
  "competitionEn",
  "round",
  "roundEn",
  "venue",
  "venueEn",
  "sourceUrl",
  "highlightUrl",
] as const;

const scoreFields = [
  "homeScore",
  "awayScore",
  "homePenalties",
  "awayPenalties",
] as const;

const teamFields = [
  "name",
  "nameEn",
  "kind",
  "countryCode",
  "clubSlug",
] as const;
const teamFieldNames = {
  name: "Name",
  nameEn: "NameEn",
  kind: "Kind",
  countryCode: "CountryCode",
  clubSlug: "ClubId",
} as const;

const sides = ["home", "away"] as const;
type Side = (typeof sides)[number];
export const thaiFootballImportFields = [
  ...textFields,
  ...scoreFields,
  "homeName",
  "homeNameEn",
  "homeKind",
  "homeCountryCode",
  "homeClubId",
  "awayName",
  "awayNameEn",
  "awayKind",
  "awayCountryCode",
  "awayClubId",
  "sourceKey",
] as const satisfies readonly (keyof ImportMatchValues)[];

const rowFields = new Set<string>([
  ...textFields,
  ...scoreFields,
  ...sides,
  "sourceKey",
  "matchId",
]);

const sourceKeyPattern = /^[a-z0-9][a-z0-9._-]*:[a-z0-9][a-z0-9._:/-]*$/i;

type FieldValue = string | number | null;
type ImportedFields = Partial<Record<keyof ImportMatchValues, FieldValue>>;
type Candidate = { id: string; description: string };

export type ImportPreviewRow = {
  line: number;
  kind: "new" | "update" | "duplicate" | "issue";
  description: string;
  matchDate?: string;
  newDetails?: {
    kickoffTime: string | null;
    status: ImportMatchValues["status"];
    score: string | null;
    shootout: string | null;
  };
  changes?: { field: string; before: string | null; after: string | null }[];
  field?: string;
  error?: string;
  candidates?: Candidate[];
};

export type ParsedImportRow = {
  line: number;
  matchId: string | null;
  sourceKey: string | null;
  fields: ImportedFields;
  clubSlugs: Partial<Record<Side, string | null>>;
};

type ImportInput = {
  rows: ParsedImportRow[];
  issues: ImportPreviewRow[];
};

type ImportClub = {
  id: string;
  slug: string;
  nameTh: string;
  nameEn: string;
};

type PlannedRow = {
  preview: ImportPreviewRow;
  before: Match | null;
  values: ImportMatchValues;
};

export type ThaiFootballImportPlan = {
  rows: ImportPreviewRow[];
  writes: PlannedRow[];
};

class ImportFieldError extends Error {
  constructor(
    message: string,
    readonly field?: string,
    readonly candidates?: Candidate[],
  ) {
    super(message);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readField(
  value: unknown,
  type: "string" | "number",
  field: string,
): FieldValue {
  if (value === null) return null;
  if (
    type === "string" &&
    typeof value === "string" &&
    !value.includes("\0") &&
    value.isWellFormed()
  )
    return value;
  if (type === "number" && typeof value === "number" && Number.isFinite(value))
    return value;
  throw new ImportFieldError(thaiFootballImportMessages.invalidField, field);
}

function parseRow(row: unknown, line: number): ParsedImportRow {
  if (!isRecord(row))
    throw new ImportFieldError(thaiFootballImportMessages.invalidRow);

  const unknown = Object.keys(row).find((key) => !rowFields.has(key));
  if (unknown !== undefined)
    throw new ImportFieldError(
      thaiFootballImportMessages.unknownField,
      unknown,
    );

  const matchId = typeof row.matchId === "string" ? row.matchId.trim() : "";
  if (Object.hasOwn(row, "matchId") && !validMatchUuid(matchId))
    throw new ImportFieldError(thaiFootballImportMessages.invalidId, "matchId");

  const sourceKey =
    typeof row.sourceKey === "string" ? row.sourceKey.trim() : "";
  if (
    Object.hasOwn(row, "sourceKey") &&
    (sourceKey.length > 160 || !sourceKeyPattern.test(sourceKey))
  )
    throw new ImportFieldError(
      thaiFootballImportMessages.invalidKey,
      "sourceKey",
    );

  const fields: ImportedFields = {};
  for (const key of textFields) {
    if (Object.hasOwn(row, key))
      fields[key] = readField(row[key], "string", key);
  }
  for (const key of scoreFields) {
    if (Object.hasOwn(row, key))
      fields[key] = readField(row[key], "number", key);
  }

  const clubSlugs: ParsedImportRow["clubSlugs"] = {};
  for (const side of sides) {
    if (!Object.hasOwn(row, side)) continue;
    const team = row[side];
    if (!isRecord(team))
      throw new ImportFieldError(thaiFootballImportMessages.invalidField, side);
    const unknown = Object.keys(team).find(
      (key) => !teamFields.some((field) => field === key),
    );
    if (unknown !== undefined)
      throw new ImportFieldError(
        thaiFootballImportMessages.unknownField,
        `${side}.${unknown}`,
      );

    for (const key of teamFields) {
      if (!Object.hasOwn(team, key)) continue;
      const value = readField(team[key], "string", `${side}.${key}`);
      if (key === "clubSlug") {
        clubSlugs[side] = typeof value === "string" ? value.trim() : null;
      } else {
        fields[`${side}${teamFieldNames[key]}`] = value;
      }
    }
  }

  return {
    line,
    matchId: matchId.toLowerCase() || null,
    sourceKey: sourceKey || null,
    fields,
    clubSlugs,
  };
}

function issue(
  line: number,
  error: ImportFieldError | MatchInputError,
  details: Pick<ImportPreviewRow, "description" | "matchDate"> = {
    description: "",
  },
): ImportPreviewRow {
  return {
    ...details,
    line,
    kind: "issue",
    error: error.message,
    ...(error instanceof ImportFieldError && {
      field: error.field,
      candidates: error.candidates,
    }),
  };
}

export function parseThaiFootballImport(
  json: unknown,
): { ok: true; input: ImportInput } | { ok: false; error: string } {
  if (typeof json !== "string")
    return { ok: false, error: thaiFootballImportMessages.invalidJson };
  if (
    json.length > THAI_FOOTBALL_IMPORT_MAX_BYTES ||
    new TextEncoder().encode(json).length > THAI_FOOTBALL_IMPORT_MAX_BYTES
  )
    return { ok: false, error: thaiFootballImportMessages.tooLarge };
  if (!json.trim())
    return { ok: false, error: thaiFootballImportMessages.empty };

  let input: unknown;
  try {
    input = JSON.parse(json.trim());
  } catch {
    return { ok: false, error: thaiFootballImportMessages.invalidJson };
  }
  if (
    isRecord(input) &&
    Object.keys(input).length === 1 &&
    Object.hasOwn(input, "matches")
  )
    input = input.matches;
  if (!Array.isArray(input) || !input.length)
    return { ok: false, error: thaiFootballImportMessages.invalidList };
  if (input.length > THAI_FOOTBALL_IMPORT_MAX_ROWS)
    return { ok: false, error: thaiFootballImportMessages.tooManyRows };

  const rows: ParsedImportRow[] = [];
  const issues: ImportPreviewRow[] = [];
  input.forEach((row: unknown, index) => {
    const line = index + 1;
    try {
      rows.push(parseRow(row, line));
    } catch (error) {
      if (!(error instanceof ImportFieldError)) throw error;
      issues.push(issue(line, error));
    }
  });
  return { ok: true, input: { rows, issues } };
}

function normalized(text: string | null | undefined) {
  return (
    text?.normalize("NFKC").toLowerCase().trim().replace(/\s+/gu, " ") || ""
  );
}

function hasCommonText(
  left: (string | null | undefined)[],
  right: (string | null | undefined)[],
) {
  const aliases = new Set(left.map(normalized).filter(Boolean));
  return right.some((name) => aliases.has(normalized(name)));
}

function sameFixture(
  left: ImportMatchValues,
  right: ImportMatchValues,
  clubs: Map<string, ImportClub>,
) {
  if (
    left.matchDate !== right.matchDate ||
    !hasCommonText(
      [left.competition, left.competitionEn],
      [right.competition, right.competitionEn],
    )
  )
    return false;

  return sides.every((side) => {
    if (
      left[`${side}Kind`] !== right[`${side}Kind`] ||
      left[`${side}CountryCode`] !== right[`${side}CountryCode`]
    )
      return false;
    const leftId = left[`${side}ClubId`];
    const rightId = right[`${side}ClubId`];
    if (leftId && rightId) return leftId === rightId;
    return hasCommonText(
      teamAliases(left, side, clubs),
      teamAliases(right, side, clubs),
    );
  });
}

function teamAliases(
  match: ImportMatchValues,
  side: Side,
  clubs: Map<string, ImportClub>,
) {
  const club = clubs.get(match[`${side}ClubId`] ?? "");
  return [
    match[`${side}Name`],
    match[`${side}NameEn`],
    club?.nameTh,
    club?.nameEn,
  ];
}

function describe(match: ImportMatchValues, clubs: Map<string, ImportClub>) {
  const home = teamAliases(match, "home", clubs).find(Boolean);
  const away = teamAliases(match, "away", clubs).find(Boolean);
  return `${home ?? "—"} · ${away ?? "—"} · ${match.competition}`;
}

function fullValues(
  row: ParsedImportRow,
  before: Match | null,
  clubs: Map<string, ImportClub>,
): ImportMatchValues {
  const fields = { ...row.fields };
  for (const side of sides) {
    const slug = row.clubSlugs[side];
    if (slug === undefined) continue;
    const club = slug === null ? null : clubs.get(slug);
    if (club === undefined)
      throw new ImportFieldError(
        thaiFootballImportMessages.missingClub,
        `${side}.clubSlug`,
      );
    fields[`${side}ClubId`] = club?.id ?? null;
  }
  const form = new FormData();
  for (const key of thaiFootballImportFields) {
    const existing =
      key === "status" && before?.status === "time_tbc"
        ? "scheduled"
        : before?.[key];
    const value = Object.hasOwn(fields, key) ? fields[key] : existing;
    if (value != null) form.set(key, String(value));
  }
  const values = parseThaiFootballForm(form);
  const unchanged = before
    ? Object.fromEntries(
        thaiFootballImportFields
          .filter((key) => !Object.hasOwn(fields, key))
          .map((key) => [key, before[key]]),
      )
    : {};
  return {
    ...values,
    ...unchanged,
    sourceKey: row.sourceKey ?? before?.sourceKey ?? null,
  };
}

function matchChanges(
  before: ImportMatchValues,
  after: ImportMatchValues,
  clubs: Map<string, ImportClub>,
) {
  return thaiFootballImportFields
    .filter((field) => before[field] !== after[field])
    .map((field) => {
      function display(value: FieldValue) {
        if (value === null) return null;
        const text = String(value);
        return field === "homeClubId" || field === "awayClubId"
          ? (clubs.get(text)?.nameTh ?? text)
          : text;
      }
      return {
        field,
        before: display(before[field]),
        after: display(after[field]),
      };
    });
}

function addDuplicateChecks(
  planned: PlannedRow[],
  clubs: Map<string, ImportClub>,
) {
  const repeated = new Set<number>();
  const conflicting = new Set<number>();
  for (const [index, entry] of planned.entries()) {
    for (const previous of planned.slice(0, index)) {
      if (
        !(entry.before && entry.before.id === previous.before?.id) &&
        !(
          entry.values.sourceKey &&
          entry.values.sourceKey === previous.values.sourceKey
        ) &&
        !sameFixture(entry.values, previous.values, clubs)
      )
        continue;

      const identical = thaiFootballImportFields.every(
        (field) => entry.values[field] === previous.values[field],
      );
      if (identical && entry.before?.id === previous.before?.id) {
        repeated.add(entry.preview.line);
      } else {
        conflicting.add(entry.preview.line);
        conflicting.add(previous.preview.line);
      }
    }
  }
  for (const entry of planned) {
    const { line, description, matchDate } = entry.preview;
    if (conflicting.has(line)) {
      entry.preview = issue(
        line,
        new ImportFieldError(thaiFootballImportMessages.conflicting),
        { description, matchDate },
      );
    } else if (repeated.has(line)) {
      entry.preview = { line, description, matchDate, kind: "duplicate" };
    }
  }
}

export function planThaiFootballImport(
  input: ImportInput,
  existing: Match[],
  clubOptions: ImportClub[],
): ThaiFootballImportPlan {
  const clubsById = new Map(clubOptions.map((club) => [club.id, club]));
  const clubsBySlug = new Map(clubOptions.map((club) => [club.slug, club]));
  const byId = new Map(existing.map((match) => [match.id, match]));
  const byKey = new Map(
    existing
      .filter((match) => match.sourceKey)
      .map((match) => [match.sourceKey, match]),
  );
  const byDate = Map.groupBy(existing, (match) => match.matchDate);
  const issues = [...input.issues];
  const planned: PlannedRow[] = [];

  for (const row of input.rows) {
    const details: Pick<ImportPreviewRow, "description" | "matchDate"> = {
      description: row.sourceKey ?? row.matchId ?? "",
      matchDate:
        typeof row.fields.matchDate === "string"
          ? row.fields.matchDate
          : undefined,
    };
    try {
      const idMatch = row.matchId ? byId.get(row.matchId) : undefined;
      const sourceMatch = row.sourceKey ? byKey.get(row.sourceKey) : undefined;
      if (row.matchId && !idMatch) {
        throw new ImportFieldError(
          thaiFootballImportMessages.missingId,
          "matchId",
        );
      }
      if (idMatch && sourceMatch && idMatch.id !== sourceMatch.id) {
        throw new ImportFieldError(
          thaiFootballImportMessages.mismatchedId,
          "sourceKey",
        );
      }
      if (
        idMatch?.sourceKey &&
        row.sourceKey &&
        idMatch.sourceKey !== row.sourceKey
      ) {
        throw new ImportFieldError(
          thaiFootballImportMessages.existingKey,
          "sourceKey",
        );
      }
      const before = idMatch ?? sourceMatch ?? null;
      const values = fullValues(row, before, clubsBySlug);
      details.description = describe(values, clubsById);
      details.matchDate = values.matchDate;
      const candidates = (byDate.get(values.matchDate) ?? []).filter(
        (match) =>
          match.id !== before?.id && sameFixture(match, values, clubsById),
      );
      const duplicate =
        candidates.length === 1 &&
        row.sourceKey === null &&
        !before &&
        thaiFootballImportFields.every(
          (field) =>
            field === "sourceKey" || candidates[0][field] === values[field],
        );
      // A stored identity resolves existing ambiguity when the fixture itself is kept.
      const knownIdentity = before && sameFixture(before, values, clubsById);
      if (candidates.length && !duplicate && !knownIdentity)
        throw new ImportFieldError(
          thaiFootballImportMessages.ambiguous,
          "matchId",
          candidates.map((match) => ({
            id: match.id,
            description: [
              describe(match, clubsById),
              match.matchDate,
              match.kickoffTime,
            ]
              .filter(Boolean)
              .join(" · "),
          })),
        );
      const changes = before ? matchChanges(before, values, clubsById) : [];
      const kind =
        duplicate || (before && !changes.length)
          ? "duplicate"
          : before
            ? "update"
            : "new";
      planned.push({
        before,
        values,
        preview: {
          ...details,
          line: row.line,
          kind,
          ...(kind === "new" && {
            newDetails: {
              kickoffTime: values.kickoffTime,
              status: values.status,
              score:
                values.homeScore === null
                  ? null
                  : `${values.homeScore}–${values.awayScore}`,
              shootout:
                values.homePenalties === null
                  ? null
                  : `${values.homePenalties}–${values.awayPenalties}`,
            },
          }),
          ...(changes.length > 0 && { changes }),
        },
      });
    } catch (error) {
      if (!(
        error instanceof ImportFieldError || error instanceof MatchInputError
      ))
        throw error;
      issues.push(issue(row.line, error, details));
    }
  }

  addDuplicateChecks(planned, clubsById);
  const rows = [...planned.map((entry) => entry.preview), ...issues].sort(
    (a, b) => a.line - b.line,
  );
  const writes = planned.filter(
    ({ preview }) => preview.kind === "new" || preview.kind === "update",
  );
  return { rows, writes };
}
