"use client";

import {
  ArrowDown,
  ArrowUp,
  Calculator,
  Link2,
  ListRestart,
  Plus,
  Trash2,
} from "lucide-react";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { ClubColor } from "@/components/fantasy/club-colors";
import { useLanguage } from "@/components/fantasy/i18n";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { LocalizedText } from "@/lib/competition-types";
import {
  compareStandings,
  deriveStanding,
  EMPTY_STANDING_COUNTS,
  STANDING_LIMITS,
  STANDING_ZONE_COLORS,
  STANDING_ZONE_LABEL_LIMIT,
  validateStandingsZones,
  type StandingCounts,
  type StandingZone,
  type StandingZoneColor,
} from "@/lib/fantasy/competition-standings";
import type {
  StandingsEditorRow,
  StandingsEditorTable,
  StandingsFixtureData,
} from "@/lib/standings-snapshot";
import { AdminNotice } from "../components";
import adminStyles from "../admin.module.css";
import styles from "./editor.module.css";

const fields = [
  "won",
  "drawn",
  "lost",
  "goalsFor",
  "goalsAgainst",
  "pointsAdjustment",
] as const satisfies ReadonlyArray<keyof StandingCounts>;
type Field = (typeof fields)[number];
type DraftRow = {
  id: string;
  entryId?: string;
  nameTh: string;
  nameEn: string;
  abbreviation?: string;
} & Record<Field, string>;
type DraftZoneFields = Omit<StandingZone, "positions"> & { positions: string };
type DraftZone = DraftZoneFields & { id: number };
export type StandingsEditorDraft = {
  throughMatchweek: string;
  rows: DraftRow[];
  zones: DraftZone[];
};

export type { StandingsFixtureData } from "@/lib/standings-snapshot";

const NAME_LIMIT = 120;
const TEAM_LIMIT = 100;
const NO_FIXTURE_CLUB = "no-club";

const fieldCopy: Record<
  Field,
  { th: string; en: string; full: { th: string; en: string } }
> = {
  won: { th: "ชนะ", en: "W", full: { th: "ชนะ", en: "Won" } },
  drawn: { th: "เสมอ", en: "D", full: { th: "เสมอ", en: "Drawn" } },
  lost: { th: "แพ้", en: "L", full: { th: "แพ้", en: "Lost" } },
  goalsFor: { th: "ได้", en: "GF", full: { th: "ประตูได้", en: "Goals for" } },
  goalsAgainst: {
    th: "เสีย",
    en: "GA",
    full: { th: "ประตูเสีย", en: "Goals against" },
  },
  pointsAdjustment: {
    th: "ปรับ",
    en: "Adj.",
    full: {
      th: "คะแนนปรับ (หักใส่ค่าติดลบ)",
      en: "Point adjustment (negative for deductions)",
    },
  },
};

const limits: Record<Field, [number, number]> = {
  won: [0, STANDING_LIMITS.matches],
  drawn: [0, STANDING_LIMITS.matches],
  lost: [0, STANDING_LIMITS.matches],
  goalsFor: [0, STANDING_LIMITS.goals],
  goalsAgainst: [0, STANDING_LIMITS.goals],
  pointsAdjustment: [-STANDING_LIMITS.adjustment, STANDING_LIMITS.adjustment],
};

function draftRow(row: StandingsEditorRow): DraftRow {
  return {
    id: row.id,
    ...(row.entryId ? { entryId: row.entryId } : {}),
    nameTh: row.name.th,
    nameEn: row.name.en,
    ...(row.abbreviation ? { abbreviation: row.abbreviation } : {}),
    won: String(row.won),
    drawn: String(row.drawn),
    lost: String(row.lost),
    goalsFor: String(row.goalsFor),
    goalsAgainst: String(row.goalsAgainst),
    pointsAdjustment: String(row.pointsAdjustment),
  };
}

export function makeStandingsEditorDraft(
  table: Pick<StandingsEditorTable, "rows" | "throughMatchweek" | "zones">,
): StandingsEditorDraft {
  return {
    throughMatchweek:
      table.throughMatchweek === null ? "" : String(table.throughMatchweek),
    rows: table.rows.map(draftRow),
    zones: table.zones.map((zone, id) => ({
      ...zone,
      id,
      positions: zone.positions.join(", "),
    })),
  };
}

function parseField(field: Field, value: string, previous?: string) {
  const trimmed = value.trim();
  if (!/^-?\d+$/.test(trimmed)) return null;
  const number = Number(trimmed);
  const [min, max] = limits[field];
  return Number.isSafeInteger(number) &&
    ((number >= min && number <= max) || number === Number(previous))
    ? number
    : null;
}

function parseZone({
  positions,
  labelTh,
  labelEn,
  color,
}: DraftZone): StandingZone {
  return {
    positions: positions.split(",").map((part) => {
      const value = part.trim();
      return /^\d+$/.test(value) ? Number(value) : NaN;
    }),
    labelTh: labelTh.trim(),
    labelEn: labelEn.trim(),
    color,
  };
}

function counts(row: DraftRow, previous?: DraftRow): StandingCounts {
  return Object.fromEntries(
    fields.map((field) => [
      field,
      parseField(field, row[field], previous?.[field]) ?? 0,
    ]),
  ) as StandingCounts;
}

function playedInvalid(row: DraftRow, previous?: DraftRow) {
  const results = ["won", "drawn", "lost"] as const;
  return (
    results.reduce((played, field) => played + Number(row[field]), 0) >
      STANDING_LIMITS.matches &&
    !results.every((field) => Number(row[field]) === Number(previous?.[field]))
  );
}

function canReadMatchweek(value: string) {
  const trimmed = value.trim();
  return (
    trimmed === "" ||
    (/^\d+$/.test(trimmed) &&
      Number(trimmed) >= 1 &&
      Number(trimmed) <= STANDING_LIMITS.matchweek)
  );
}

function englishNameKey(value: string) {
  return value.trim().normalize("NFKC").toLowerCase();
}

function nameInvalid(value: string) {
  const length = value.trim().length;
  return length === 0 || length > NAME_LIMIT;
}

type ParsedDraft =
  | { ok: false; message: LocalizedText }
  | {
      ok: true;
      value: Pick<StandingsEditorTable, "throughMatchweek" | "zones" | "rows">;
    };

export function readStandingsEditorDraft(
  draft: StandingsEditorDraft,
  editableTeams: boolean,
  baseline?: StandingsEditorDraft,
): ParsedDraft {
  const zones = draft.zones.map(parseZone);
  const zoneProblem = validateStandingsZones(zones, draft.rows.length);
  if (zoneProblem) return { ok: false, message: zoneProblem };
  if (!canReadMatchweek(draft.throughMatchweek)) {
    return {
      ok: false,
      message: {
        th: `ข้อมูลถึงนัดที่ต้องเป็นจำนวนเต็ม 1–${STANDING_LIMITS.matchweek} หรือเว้นว่าง`,
        en: `Through matchweek must be a whole number from 1 to ${STANDING_LIMITS.matchweek}, or left blank.`,
      },
    };
  }
  if (
    editableTeams &&
    (draft.rows.length === 0 || draft.rows.length > TEAM_LIMIT)
  ) {
    return {
      ok: false,
      message: {
        th: `กรุณาระบุ 1–${TEAM_LIMIT} ทีมในตาราง`,
        en: `Enter 1–${TEAM_LIMIT} clubs in the table.`,
      },
    };
  }
  const names = new Set<string>();
  const previousRows = new Map(baseline?.rows.map((row) => [row.id, row]));
  const rows: StandingsEditorRow[] = [];
  for (const [index, row] of draft.rows.entries()) {
    const key = englishNameKey(row.nameEn);
    const previous = previousRows.get(row.id);
    if (
      editableTeams &&
      (nameInvalid(row.nameTh) || nameInvalid(row.nameEn) || names.has(key))
    ) {
      return {
        ok: false,
        message: {
          th: `ตรวจชื่อทีมทั้งสองภาษาและชื่อภาษาอังกฤษที่ซ้ำกันในอันดับ ${index + 1}`,
          en: `Check the bilingual club name and any duplicate English names at rank ${index + 1}.`,
        },
      };
    }
    if (playedInvalid(row, previous)) {
      return {
        ok: false,
        message: {
          th: `อันดับ ${index + 1} มีจำนวนนัดเกิน ${STANDING_LIMITS.matches}`,
          en: `Matches played at rank ${index + 1} cannot exceed ${STANDING_LIMITS.matches}.`,
        },
      };
    }
    if (
      fields.some(
        (field) => parseField(field, row[field], previous?.[field]) === null,
      )
    ) {
      return {
        ok: false,
        message: {
          th: `กรุณาตรวจตัวเลขที่ไฮไลต์ในอันดับ ${index + 1}`,
          en: `Check the highlighted numbers at rank ${index + 1}.`,
        },
      };
    }
    names.add(key);
    rows.push({
      id: row.id,
      ...(row.entryId ? { entryId: row.entryId } : {}),
      name: { th: row.nameTh.trim(), en: row.nameEn.trim() },
      ...(row.abbreviation ? { abbreviation: row.abbreviation } : {}),
      ...counts(row, previous),
    });
  }
  return {
    ok: true,
    value: {
      rows,
      zones,
      throughMatchweek:
        draft.throughMatchweek.trim() === ""
          ? null
          : Number(draft.throughMatchweek),
    },
  };
}

function signed(value: number) {
  return value > 0 ? `+${value}` : value < 0 ? `−${Math.abs(value)}` : "0";
}

export function StandingsTableEditor({
  draft,
  onChange,
  baseline,
  editableTeams,
  fixture,
  saved = false,
  pending = false,
  tableName,
}: {
  draft: StandingsEditorDraft;
  onChange: Dispatch<SetStateAction<StandingsEditorDraft>>;
  baseline?: StandingsEditorDraft;
  editableTeams: boolean;
  fixture?: StandingsFixtureData;
  saved?: boolean;
  pending?: boolean;
  tableName?: LocalizedText | null;
}) {
  const { language } = useLanguage();
  const label = (th: string, en: string) => (language === "th" ? th : en);
  const clubs = useMemo(
    () => new Map(fixture?.clubs.map((club) => [club.entryId, club])),
    [fixture],
  );
  const suggestedByEntry = useMemo(
    () =>
      new Map(
        fixture?.rows.flatMap((row) =>
          row.entryId ? [[row.entryId, row] as const] : [],
        ),
      ),
    [fixture],
  );
  const [notice, setNotice] = useState<LocalizedText | null>(null);
  const [fixtureLink, setFixtureLink] = useState<{
    rowId: string;
    clubId: string;
  } | null>(null);
  const zoneEditorId = useId();
  const pendingFocus = useRef<string | null>(null);
  const fixtureLinkTrigger = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    const id = pendingFocus.current;
    if (!id) return;
    pendingFocus.current = null;
    document.getElementById(id)?.focus();
  }, [draft]);

  const baselineRows = new Map(
    baseline?.rows.map((row, index) => [row.id, { row, index }]),
  );
  const nameOccurrences = new Map<string, number>();
  for (const row of draft.rows) {
    const key = englishNameKey(row.nameEn);
    nameOccurrences.set(key, (nameOccurrences.get(key) ?? 0) + 1);
  }
  const linkedEntries = new Set(draft.rows.map((row) => row.entryId));
  const linkRow = draft.rows.find((row) => row.id === fixtureLink?.rowId);
  const clubCount = draft.rows.length;
  const matchweekInvalid = !canReadMatchweek(draft.throughMatchweek);
  const zones = draft.zones.map(parseZone);
  const zoneProblem = validateStandingsZones(zones, clubCount);
  const rowCounts = (row: DraftRow) =>
    counts(row, baselineRows.get(row.id)?.row);
  const derived = draft.rows.map((row) => deriveStanding(rowCounts(row)));
  const outOfOrder = derived.findIndex(
    (row, index) => index > 0 && row.points > derived[index - 1].points,
  );

  const setDraft: typeof onChange = (update) => {
    setNotice(null);
    onChange(update);
  };
  const updateZone = (id: number, fields: Partial<DraftZoneFields>) => {
    setDraft((current) => ({
      ...current,
      zones: current.zones.map((zone) =>
        zone.id === id ? { ...zone, ...fields } : zone,
      ),
    }));
  };
  const addZone = () => {
    const id = draft.zones.reduce(
      (next, zone) => Math.max(next, zone.id + 1),
      0,
    );
    pendingFocus.current = `${zoneEditorId}-${id}-positions`;
    setDraft((current) => ({
      ...current,
      zones: [
        ...current.zones,
        { id, positions: "", labelTh: "", labelEn: "", color: "green" },
      ],
    }));
  };
  const removeZone = (index: number) => {
    const nextZone = draft.zones[index + 1] ?? draft.zones[index - 1];
    pendingFocus.current = nextZone
      ? `${zoneEditorId}-${nextZone.id}-remove`
      : `${zoneEditorId}-add`;
    const id = draft.zones[index].id;
    setDraft((current) => ({
      ...current,
      zones: current.zones.filter((zone) => zone.id !== id),
    }));
  };
  const updateRow = (id: string, update: Partial<DraftRow>) => {
    setDraft((current) => ({
      ...current,
      rows: current.rows.map((row) =>
        row.id === id ? { ...row, ...update } : row,
      ),
    }));
  };
  const applyFixtureLink = () => {
    if (!fixtureLink || !linkRow) return;
    const club = clubs.get(fixtureLink.clubId);
    updateRow(linkRow.id, {
      entryId: club?.entryId,
      nameTh: linkRow.nameTh.trim() ? linkRow.nameTh : (club?.name.th ?? ""),
      nameEn: linkRow.nameEn.trim() ? linkRow.nameEn : (club?.name.en ?? ""),
    });
    setFixtureLink(null);
  };
  const addRow = () => {
    const id = crypto.randomUUID();
    pendingFocus.current = `${zoneEditorId}-${id}-thai-name`;
    setDraft((current) => ({
      ...current,
      rows: [
        ...current.rows,
        draftRow({ id, name: { th: "", en: "" }, ...EMPTY_STANDING_COUNTS }),
      ],
    }));
  };
  const removeRow = (index: number) => {
    const adjacent = draft.rows[index + 1] ?? draft.rows[index - 1];
    pendingFocus.current = adjacent
      ? `${zoneEditorId}-${adjacent.id}-remove-row`
      : `${zoneEditorId}-add-row`;
    const id = draft.rows[index].id;
    setDraft((current) => ({
      ...current,
      rows: current.rows.filter((row) => row.id !== id),
    }));
  };
  const move = (index: number, delta: -1 | 1) => {
    setDraft((current) => {
      const target = index + delta;
      if (target < 0 || target >= current.rows.length) return current;
      const rows = [...current.rows];
      [rows[index], rows[target]] = [rows[target], rows[index]];
      return { ...current, rows };
    });
  };
  const sortByPoints = () => {
    setDraft((current) => ({
      ...current,
      rows: current.rows
        .map((row, index) => ({ row, index }))
        .sort(
          (a, b) =>
            compareStandings(rowCounts(a.row), rowCounts(b.row)) ||
            a.index - b.index,
        )
        .map(({ row }) => row),
    }));
    setNotice({
      th: "เรียงตามคะแนน ผลต่างประตู และประตูได้แล้ว หากยังเท่ากันให้ตรวจผลการพบกันและย้ายแถวเอง",
      en: "Sorted by points, goal difference and goals scored. Check head-to-head for remaining ties and move rows manually.",
    });
  };
  const fillFromResults = () => {
    if (!fixture) return;
    setDraft((current) => {
      const rowsByEntry = new Map(
        current.rows.map((row) => [row.entryId, row]),
      );
      const order = editableTeams
        ? current.rows
        : fixture.rows.map(
            (row) =>
              (row.entryId && rowsByEntry.get(row.entryId)) || draftRow(row),
          );
      return {
        ...current,
        throughMatchweek:
          fixture.throughMatchweek === null
            ? ""
            : String(fixture.throughMatchweek),
        rows: order.map((row) => {
          const suggested = row.entryId
            ? suggestedByEntry.get(row.entryId)
            : undefined;
          if (!suggested) return row;
          return {
            ...row,
            won: String(suggested.won),
            drawn: String(suggested.drawn),
            lost: String(suggested.lost),
            goalsFor: String(suggested.goalsFor),
            goalsAgainst: String(suggested.goalsAgainst),
          };
        }),
      };
    });
    setNotice({
      th: `ดึงข้อมูลจาก ${fixture.resultCount} นัดที่จบแล้ว ตรวจสอบก่อนกดบันทึก`,
      en: `Filled from ${fixture.resultCount} finished matches. Review before saving.`,
    });
  };

  const zoneByPosition = new Map<number, StandingZoneColor>();
  zones.forEach((zone) =>
    zone.positions.forEach((position) => {
      if (Number.isInteger(position) && !zoneByPosition.has(position))
        zoneByPosition.set(position, zone.color);
    }),
  );

  return (
    <fieldset className={styles.body} disabled={pending}>
      <section
        className={adminStyles.panel}
        aria-labelledby={`${zoneEditorId}-table`}
      >
        <div className={styles.panelHeader}>
          <div>
            <h2
              id={`${zoneEditorId}-table`}
              data-localize={tableName ? "off" : undefined}
            >
              {tableName?.[language] ||
                label("แก้ไขตารางคะแนน", "Edit the table")}
            </h2>
            <dl className={styles.status}>
              <div>
                <dt>{label("สถานะตาราง", "Table status")}</dt>
                <dd>
                  {saved
                    ? label("บันทึกแล้ว", "Saved")
                    : label("ยังไม่เคยบันทึก", "Never saved")}
                </dd>
              </div>
              {fixture && (
                <div>
                  <dt>{label("ผลที่จบแล้ว", "Finished results")}</dt>
                  <dd>
                    {label(
                      `${fixture.resultCount} นัด`,
                      `${fixture.resultCount} matches`,
                    )}
                    {fixture.throughMatchweek !== null &&
                      label(
                        ` · ถึงนัดที่ ${fixture.throughMatchweek}`,
                        ` · to matchweek ${fixture.throughMatchweek}`,
                      )}
                  </dd>
                </div>
              )}
              <div>
                <dt>{label("สโมสร", "Clubs")}</dt>
                <dd>{clubCount}</dd>
              </div>
            </dl>
          </div>
          <label className={styles.matchweekField}>
            <span>{label("ข้อมูลถึงนัดที่", "Through matchweek")}</span>
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              max={STANDING_LIMITS.matchweek}
              step={1}
              value={draft.throughMatchweek}
              aria-invalid={matchweekInvalid || undefined}
              onChange={(event) => {
                setDraft((current) => ({
                  ...current,
                  throughMatchweek: event.target.value,
                }));
              }}
            />
          </label>
        </div>

        <div className={styles.tools}>
          {fixture && (
            <Button
              type="button"
              variant="outline"
              className={styles.action}
              onClick={fillFromResults}
              disabled={
                fixture.resultCount === 0 ||
                (editableTeams &&
                  !draft.rows.some(
                    (row) => row.entryId && suggestedByEntry.has(row.entryId),
                  ))
              }
            >
              <Calculator aria-hidden="true" />
              {label("ดึงจากผลการแข่งขัน", "Fill from results")}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            className={styles.action}
            onClick={sortByPoints}
            disabled={clubCount < 2}
          >
            <ListRestart aria-hidden="true" />
            {label("เรียงตามคะแนน", "Sort by points")}
          </Button>
          {editableTeams && (
            <Button
              id={`${zoneEditorId}-add-row`}
              type="button"
              variant="outline"
              className={styles.action}
              onClick={addRow}
              disabled={clubCount >= TEAM_LIMIT}
            >
              <Plus aria-hidden="true" />
              {label("เพิ่มทีม", "Add club")}
            </Button>
          )}
          <p className={adminStyles.fieldNote}>
            {label(
              "ลำดับแถวคืออันดับที่จะแสดง ใช้ลูกศรย้ายแถวเมื่อต้องตัดสินด้วยผลการพบกัน จำนวนนัดและคะแนนคำนวณให้อัตโนมัติ",
              "Row order is the published position. Use the arrows for head-to-head tie-breaks. Played and points are calculated for you.",
            )}
          </p>
        </div>

        {notice && <AdminNotice tone="info">{notice[language]}</AdminNotice>}
        {outOfOrder > 0 && (
          <AdminNotice
            tone="warning"
            title={label("ตรวจลำดับอีกครั้ง", "Check the order")}
          >
            {label(
              `อันดับ ${outOfOrder + 1} มีคะแนนมากกว่าอันดับ ${outOfOrder} กดเรียงตามคะแนนหรือย้ายแถวก่อนบันทึก`,
              `Position ${outOfOrder + 1} has more points than position ${outOfOrder}. Sort by points or move the row before saving.`,
            )}
          </AdminNotice>
        )}

        <div
          className={`${adminStyles.scroll} ${styles.scroll}`}
          tabIndex={0}
          role="region"
          aria-label={label("ตารางคะแนนที่แก้ไขได้", "Editable league table")}
        >
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col" className={styles.clubHead}>
                  {editableTeams
                    ? label(
                        "ชื่อทีม (ไทย / อังกฤษ)",
                        "Club name (Thai / English)",
                      )
                    : label("สโมสร", "Club")}
                </th>
                {fields.map((field) => (
                  <th scope="col" key={field}>
                    <abbr title={fieldCopy[field].full[language]}>
                      {label(fieldCopy[field].th, fieldCopy[field].en)}
                    </abbr>
                  </th>
                ))}
                <th scope="col">{label("แข่ง", "P")}</th>
                <th scope="col">+/-</th>
                <th scope="col">{label("คะแนน", "Pts")}</th>
                <th scope="col">
                  <span className="sr-only">
                    {label("จัดการแถว", "Row actions")}
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {draft.rows.map((row, index) => {
                const club = row.entryId ? clubs.get(row.entryId) : undefined;
                const name =
                  (language === "th" ? row.nameTh : row.nameEn).trim() ||
                  label(`ทีมอันดับ ${index + 1}`, `Club at rank ${index + 1}`);
                const before = baselineRows.get(row.id);
                const changed =
                  !before ||
                  before.index !== index ||
                  before.row.entryId !== row.entryId ||
                  before.row.nameTh !== row.nameTh ||
                  before.row.nameEn !== row.nameEn ||
                  fields.some((field) => before.row[field] !== row[field]);
                const result = derived[index];
                const playedTooHigh = playedInvalid(row, before?.row);
                return (
                  <tr
                    key={row.id}
                    className={changed ? styles.changed : undefined}
                    data-standings-zone-color={zoneByPosition.get(index + 1)}
                  >
                    <td className={styles.positionCell}>
                      <span className={styles.position}>{index + 1}</span>
                      {changed && (
                        <span className="sr-only">
                          {label(" (แก้ไขแล้ว)", " (edited)")}
                        </span>
                      )}
                    </td>
                    <th scope="row" className={styles.club}>
                      <span>
                        {club && (
                          <ClubColor
                            color={club.colors[0]}
                            secondaryColor={club.colors[1]}
                            size="small"
                            label={label(
                              `สีประจำทีม ${name}`,
                              `${name} team colours`,
                            )}
                          />
                        )}
                        {editableTeams ? (
                          <span className={styles.clubFields}>
                            <Input
                              id={`${zoneEditorId}-${row.id}-thai-name`}
                              value={row.nameTh}
                              maxLength={NAME_LIMIT}
                              placeholder={label(
                                "ชื่อทีมภาษาไทย",
                                "Thai club name",
                              )}
                              aria-label={label(
                                `ชื่อทีมภาษาไทย อันดับ ${index + 1}`,
                                `Thai club name, rank ${index + 1}`,
                              )}
                              aria-required="true"
                              aria-invalid={
                                nameInvalid(row.nameTh) || undefined
                              }
                              onChange={(event) =>
                                updateRow(row.id, {
                                  nameTh: event.target.value,
                                })
                              }
                            />
                            <Input
                              value={row.nameEn}
                              maxLength={NAME_LIMIT}
                              placeholder={label(
                                "ชื่อทีมภาษาอังกฤษ",
                                "English club name",
                              )}
                              aria-label={label(
                                `ชื่อทีมภาษาอังกฤษ อันดับ ${index + 1}`,
                                `English club name, rank ${index + 1}`,
                              )}
                              aria-required="true"
                              aria-invalid={
                                nameInvalid(row.nameEn) ||
                                (nameOccurrences.get(
                                  englishNameKey(row.nameEn),
                                ) ?? 0) > 1 ||
                                undefined
                              }
                              onChange={(event) =>
                                updateRow(row.id, {
                                  nameEn: event.target.value,
                                })
                              }
                            />
                          </span>
                        ) : (
                          <span title={name}>{name}</span>
                        )}
                      </span>
                    </th>
                    {fields.map((field) => {
                      const previous = before?.row[field];
                      const invalid =
                        parseField(field, row[field], previous) === null;
                      const baselineNumber =
                        previous === undefined
                          ? limits[field][0]
                          : Number(previous);
                      return (
                        <td key={field}>
                          <Input
                            className={styles.number}
                            type="number"
                            inputMode={
                              field === "pointsAdjustment" ? "text" : "numeric"
                            }
                            step={1}
                            min={Math.min(baselineNumber, limits[field][0])}
                            max={Math.max(baselineNumber, limits[field][1])}
                            value={row[field]}
                            aria-label={`${name} — ${fieldCopy[field].full[language]}`}
                            aria-invalid={invalid || undefined}
                            onChange={(event) =>
                              updateRow(row.id, { [field]: event.target.value })
                            }
                          />
                        </td>
                      );
                    })}
                    <td
                      className={styles.computed}
                      data-invalid={playedTooHigh || undefined}
                    >
                      {result.played}
                    </td>
                    <td className={styles.computed}>
                      {signed(result.goalDifference)}
                    </td>
                    <td className={styles.points}>{result.points}</td>
                    <td>
                      <span className={styles.moves}>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className={styles.move}
                          onClick={() => move(index, -1)}
                          disabled={index === 0}
                          aria-label={label(
                            `เลื่อน ${name} ขึ้น`,
                            `Move ${name} up`,
                          )}
                        >
                          <ArrowUp aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className={styles.move}
                          onClick={() => move(index, 1)}
                          disabled={index === draft.rows.length - 1}
                          aria-label={label(
                            `เลื่อน ${name} ลง`,
                            `Move ${name} down`,
                          )}
                        >
                          <ArrowDown aria-hidden="true" />
                        </Button>
                        {editableTeams && fixture && (
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className={styles.move}
                            aria-label={label(
                              `เชื่อมผลการแข่งขันสำหรับ ${name}`,
                              `Link fixture results for ${name}`,
                            )}
                            title={
                              club
                                ? club.name[language]
                                : label(
                                    "เชื่อมผลการแข่งขัน",
                                    "Link fixture results",
                                  )
                            }
                            onClick={(event) => {
                              fixtureLinkTrigger.current = event.currentTarget;
                              setFixtureLink({
                                rowId: row.id,
                                clubId: row.entryId ?? NO_FIXTURE_CLUB,
                              });
                            }}
                          >
                            <Link2 aria-hidden="true" />
                          </Button>
                        )}
                        {editableTeams && (
                          <Button
                            id={`${zoneEditorId}-${row.id}-remove-row`}
                            type="button"
                            variant="outline"
                            size="icon"
                            className={`${styles.move} ${styles.removeRow}`}
                            onClick={() => removeRow(index)}
                            aria-label={label(`ลบ ${name}`, `Remove ${name}`)}
                          >
                            <Trash2 aria-hidden="true" />
                          </Button>
                        )}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {clubCount === 0 && (
                <tr>
                  <td colSpan={fields.length + 6} className={styles.emptyTable}>
                    {editableTeams
                      ? label(
                          "เพิ่มทีมเพื่อเริ่มกรอกตารางคะแนน",
                          "Add a club to start the table.",
                        )
                      : label(
                          "ยังไม่มีทีมในตารางคะแนน",
                          "There are no clubs in the table.",
                        )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section
        className={adminStyles.panel}
        aria-labelledby={`${zoneEditorId}-zones`}
        data-localize="off"
      >
        <div className={styles.panelHeader}>
          <div>
            <h2 id={`${zoneEditorId}-zones`}>
              {label("กลุ่มอันดับและสี", "Rank groups and colors")}
            </h2>
            <p id={`${zoneEditorId}-help`} className={adminStyles.hint}>
              {clubCount > 0
                ? label(
                    `กำหนดสีให้อันดับ 1–${clubCount} คั่นด้วยจุลภาค เช่น 1,2,3 แต่ละอันดับอยู่ได้หนึ่งกลุ่ม หากเว้นข้อความอังกฤษ ระบบจะใช้ข้อความไทย`,
                    `Enter ranks 1 to ${clubCount} separated by commas, for example 1,2,3. Each rank can belong to one group. Leave the English label blank to use Thai.`,
                  )
                : label(
                    "เพิ่มกลุ่มอันดับได้เมื่อมีสโมสรในฤดูกาลนี้",
                    "Rank groups are available when the season has clubs.",
                  )}
            </p>
          </div>
        </div>
        {draft.zones.length === 0 ? (
          <p className={styles.emptyZones}>
            {label(
              "ยังไม่มีกลุ่มอันดับที่แสดงสีในตารางคะแนน",
              "No rank groups display a color on the table yet.",
            )}
          </p>
        ) : (
          <div className={styles.zoneList}>
            <div className={styles.zoneHead} aria-hidden="true">
              <span>{label("สี", "Color")}</span>
              <span>{label("อันดับ", "Ranks")}</span>
              <span>{label("ข้อความภาษาไทย", "Thai label")}</span>
              <span>
                {label("ข้อความอังกฤษ (ไม่บังคับ)", "English label (optional)")}
              </span>
              <span />
            </div>
            {draft.zones.map((zone, index) => {
              const groupId = `${zoneEditorId}-${zone.id}`;
              const groupName = label(
                `กลุ่ม ${index + 1}`,
                `Group ${index + 1}`,
              );
              return (
                <div
                  key={zone.id}
                  role="group"
                  aria-label={groupName}
                  className={styles.zoneRow}
                  data-standings-zone-color={zone.color}
                >
                  <div className={styles.zoneField}>
                    <span id={`${groupId}-color`} className={styles.zoneLabel}>
                      {label("สี", "Color")}
                    </span>
                    <Select<StandingZoneColor>
                      value={zone.color}
                      disabled={pending}
                      onValueChange={(color) => {
                        if (color) updateZone(zone.id, { color });
                      }}
                    >
                      <SelectTrigger
                        className={styles.zoneSelect}
                        aria-labelledby={`${groupId}-color`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent align="start">
                        {STANDING_ZONE_COLORS.map((color) => (
                          <SelectItem key={color.value} value={color.value}>
                            <span className={styles.zoneColorLabel}>
                              <span
                                className={styles.zoneSwatch}
                                data-standings-zone-color={color.value}
                                aria-hidden="true"
                              />
                              {color[language]}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <label className={styles.zoneField}>
                    <span className={styles.zoneLabel}>
                      {label("อันดับ", "Ranks")}
                    </span>
                    <Input
                      id={`${groupId}-positions`}
                      type="text"
                      placeholder="1,2,3"
                      value={zone.positions}
                      aria-required="true"
                      aria-describedby={
                        zoneProblem
                          ? `${zoneEditorId}-help ${zoneEditorId}-error`
                          : `${zoneEditorId}-help`
                      }
                      onChange={(event) =>
                        updateZone(zone.id, { positions: event.target.value })
                      }
                    />
                  </label>
                  <label className={styles.zoneField}>
                    <span className={styles.zoneLabel}>
                      {label("ข้อความภาษาไทย", "Thai label")}
                    </span>
                    <Input
                      type="text"
                      maxLength={STANDING_ZONE_LABEL_LIMIT}
                      value={zone.labelTh}
                      aria-required="true"
                      aria-invalid={
                        zoneProblem && !zone.labelTh.trim() ? true : undefined
                      }
                      onChange={(event) =>
                        updateZone(zone.id, { labelTh: event.target.value })
                      }
                    />
                  </label>
                  <label className={styles.zoneField}>
                    <span className={styles.zoneLabel}>
                      {label(
                        "ข้อความอังกฤษ (ไม่บังคับ)",
                        "English label (optional)",
                      )}
                    </span>
                    <Input
                      type="text"
                      maxLength={STANDING_ZONE_LABEL_LIMIT}
                      value={zone.labelEn}
                      onChange={(event) =>
                        updateZone(zone.id, { labelEn: event.target.value })
                      }
                    />
                  </label>
                  <Button
                    id={`${groupId}-remove`}
                    type="button"
                    variant="ghost"
                    size="icon"
                    className={styles.removeZone}
                    aria-label={label(`ลบ${groupName}`, `Remove ${groupName}`)}
                    title={label(`ลบ${groupName}`, `Remove ${groupName}`)}
                    onClick={() => removeZone(index)}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              );
            })}
          </div>
        )}
        <Button
          id={`${zoneEditorId}-add`}
          type="button"
          variant="outline"
          className={`${styles.action} ${styles.addZone}`}
          disabled={draft.zones.length >= clubCount}
          onClick={addZone}
        >
          <Plus aria-hidden="true" />
          {label("เพิ่มกลุ่ม", "Add group")}
        </Button>
        {zoneProblem && (
          <p
            id={`${zoneEditorId}-error`}
            className={styles.zoneError}
            role="status"
          >
            {zoneProblem[language]}
          </p>
        )}
      </section>
      <Dialog
        open={Boolean(fixtureLink && linkRow)}
        onOpenChange={(open) => {
          if (!open) setFixtureLink(null);
        }}
      >
        {fixture && fixtureLink && linkRow && (
          <DialogContent
            className="product-dialog"
            showCloseButton={false}
            finalFocus={fixtureLinkTrigger}
          >
            <DialogHeader>
              <DialogTitle>
                {label("เชื่อมผลการแข่งขัน", "Link fixture results")}
              </DialogTitle>
              <DialogDescription>
                {label(
                  "เลือกทีมจากชุดผลการแข่งขันเพื่อดึงสถิติมาใส่แถวนี้",
                  "Choose the club whose fixture results can fill this row.",
                )}
              </DialogDescription>
            </DialogHeader>
            <div className={styles.zoneField}>
              <label htmlFor={`${zoneEditorId}-fixture-club`}>
                {label("ทีมในชุดผลการแข่งขัน", "Club in fixture source")}
              </label>
              <Select<string>
                value={fixtureLink.clubId}
                onValueChange={(clubId) => {
                  if (clubId) setFixtureLink({ ...fixtureLink, clubId });
                }}
              >
                <SelectTrigger
                  id={`${zoneEditorId}-fixture-club`}
                  className={styles.zoneSelect}
                >
                  <SelectValue data-localize="off" />
                </SelectTrigger>
                <SelectContent align="start" alignItemWithTrigger={false}>
                  <SelectItem value={NO_FIXTURE_CLUB}>
                    {label("ไม่เชื่อมทีม", "No linked club")}
                  </SelectItem>
                  {fixture.clubs
                    .filter(
                      (club) =>
                        club.entryId === linkRow.entryId ||
                        !linkedEntries.has(club.entryId),
                    )
                    .map((club) => (
                      <SelectItem
                        key={club.entryId}
                        value={club.entryId}
                        data-localize="off"
                      >
                        {club.name[language]}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter className="modal-actions border-t-0">
              <DialogClose render={<Button type="button" variant="outline" />}>
                {label("ยกเลิก", "Cancel")}
              </DialogClose>
              <Button type="button" onClick={applyFixtureLink}>
                {label("ใช้การเชื่อมโยง", "Apply link")}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </fieldset>
  );
}
