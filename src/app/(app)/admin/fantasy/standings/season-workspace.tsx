"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import {
  useEffect,
  useId,
  useState,
  useTransition,
  type SetStateAction,
} from "react";
import { useLanguage } from "@/components/fantasy/i18n";
import { useNavigationBlocker } from "@/components/fantasy/navigation-blocker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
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
import type { AdminStandingsWorkspace } from "@/data/standings";
import type { LocalizedText } from "@/lib/competition-types";
import { EMPTY_STANDING_COUNTS } from "@/lib/fantasy/competition-standings";
import type {
  StandingsEditorTable,
  StandingsFixtureData,
} from "@/lib/standings-snapshot";
import { AdminActionButton } from "../admin-action-button";
import { AdminNotice } from "../components";
import admin from "../admin.module.css";
import { loadStandingsFixtureAction, saveSeasonTablesAction } from "./actions";
import styles from "./catalog.module.css";
import {
  makeStandingsEditorDraft,
  readStandingsEditorDraft,
  StandingsTableEditor,
  type StandingsEditorDraft,
} from "./editor";
import editor from "./editor.module.css";

type TableDraft = Pick<
  StandingsEditorTable,
  "id" | "name" | "fixtureSeasonId"
> & {
  draft: StandingsEditorDraft;
};
type TableSettings = Pick<TableDraft, "name" | "fixtureSeasonId">;
type SaveResult =
  { success: true } | { success: false; message: LocalizedText };

const saveError = {
  th: "บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง",
  en: "Could not save. Please try again.",
};

function toTableDraft(table: StandingsEditorTable): TableDraft {
  return {
    id: table.id,
    name: table.name,
    fixtureSeasonId: table.fixtureSeasonId,
    draft: makeStandingsEditorDraft(table),
  };
}

function identifyFixtureClubs(
  rows: StandingsEditorDraft["rows"],
  clubs: StandingsFixtureData["clubs"] = [],
) {
  const key = (name: string) => name.normalize("NFKC").trim().toLowerCase();
  const fixtureNames = clubs.map(({ entryId, name }) => ({
    entryId,
    th: key(name.th),
    en: key(name.en),
  }));
  const matches = rows.map(({ nameTh, nameEn }) => {
    const th = key(nameTh);
    const en = key(nameEn);
    const candidates = fixtureNames.filter(
      (club) => (th && club.th === th) || (en && club.en === en),
    );
    return candidates.length === 1 ? candidates[0].entryId : undefined;
  });
  const rowCountByEntry = new Map<string, number>();
  for (const id of matches) {
    if (id) rowCountByEntry.set(id, (rowCountByEntry.get(id) ?? 0) + 1);
  }
  return rows.map((row, index) => {
    const id = matches[index];
    return {
      ...row,
      entryId: id && rowCountByEntry.get(id) === 1 ? id : undefined,
    };
  });
}

export function SeasonStandingsWorkspace({
  competitionSlug,
  seasonSlug,
  data,
}: {
  competitionSlug: string;
  seasonSlug: string;
  data: AdminStandingsWorkspace;
}) {
  const { language, translate: t } = useLanguage();
  const { setNavigationBlocked } = useNavigationBlocker();
  const [baseline, setBaseline] = useState(() => data.tables.map(toTableDraft));
  const [tables, setTables] = useState(baseline);
  const [revision, setRevision] = useState(data.revision);
  const [fixtures, setFixtures] = useState(data.fixtureData);
  const [selectedId, setSelectedId] = useState(tables[0]?.id);
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<SaveResult | null>(null);
  const [settings, setSettings] = useState<{ tableId?: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const selectorId = useId();
  const selected = tables.find((table) => table.id === selectedId) ?? tables[0];
  const selectedIndex = tables.findIndex((table) => table.id === selected?.id);
  const selectedBaseline = baseline.find((table) => table.id === selected?.id);
  const dirty =
    tables.length !== baseline.length ||
    tables.some(
      (table, index) =>
        table !== baseline[index] &&
        JSON.stringify(table) !== JSON.stringify(baseline[index]),
    );

  useEffect(() => {
    setNavigationBlocked(dirty);
    return () => setNavigationBlocked(false);
  }, [dirty, setNavigationBlocked]);

  useEffect(() => {
    if (!dirty) return;
    function keepEdits(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    window.addEventListener("beforeunload", keepEdits);
    return () => window.removeEventListener("beforeunload", keepEdits);
  }, [dirty]);

  function updateDraft(change: SetStateAction<StandingsEditorDraft>) {
    if (!selected || pending) return;
    setResult(null);
    setTables((current) =>
      current.map((table) =>
        table.id === selected.id
          ? {
              ...table,
              draft:
                typeof change === "function" ? change(table.draft) : change,
            }
          : table,
      ),
    );
  }

  function moveTable(direction: -1 | 1) {
    const nextIndex = selectedIndex + direction;
    if (selectedIndex < 0 || nextIndex < 0 || nextIndex >= tables.length)
      return;
    const next = [...tables];
    [next[selectedIndex], next[nextIndex]] = [
      next[nextIndex],
      next[selectedIndex],
    ];
    setTables(next);
    setResult(null);
  }

  function removeTable() {
    if (!selected) return;
    const next = tables.filter((table) => table.id !== selected.id);
    setTables(next);
    setSelectedId(next[selectedIndex]?.id ?? next.at(-1)?.id);
    setResult(null);
  }

  async function applyTableSettings(values: TableSettings, table?: TableDraft) {
    const fixtureId = values.fixtureSeasonId;
    const fixture = fixtureId
      ? (fixtures[fixtureId] ?? (await loadStandingsFixtureAction(fixtureId)))
      : undefined;
    if (fixture && fixtureId) {
      setFixtures((current) => ({ ...current, [fixtureId]: fixture }));
    }
    const id = table?.id ?? crypto.randomUUID().replaceAll("-", "");
    const next = toTableDraft({
      ...values,
      id,
      throughMatchweek: null,
      zones: [],
      rows:
        fixture?.rows.map((row) => ({ ...row, ...EMPTY_STANDING_COUNTS })) ??
        [],
    });
    if (table) {
      if (table.fixtureSeasonId === fixtureId || table.draft.rows.length) {
        next.draft = {
          ...table.draft,
          throughMatchweek:
            table.fixtureSeasonId === fixtureId
              ? table.draft.throughMatchweek
              : "",
          rows:
            table.fixtureSeasonId === fixtureId
              ? table.draft.rows
              : identifyFixtureClubs(table.draft.rows, fixture?.clubs),
        };
      }
      setTables((current) =>
        current.map((row) => (row.id === id ? next : row)),
      );
    } else {
      setTables((current) => [...current, next]);
    }
    setSelectedId(id);
    setResult(null);
    setSettings(null);
  }

  function discard() {
    setTables(baseline);
    setReason("");
    setResult(null);
  }

  function save() {
    if (!dirty || pending) return;
    const submission: StandingsEditorTable[] = [];
    for (const table of tables) {
      const original = baseline.find(({ id }) => id === table.id);
      const parsed = readStandingsEditorDraft(
        table.draft,
        true,
        original?.draft,
      );
      if (!parsed.ok || (!table.name && tables.length > 1)) {
        setSelectedId(table.id);
        setResult({
          success: false,
          message: !parsed.ok
            ? parsed.message
            : {
                th: "กรุณาใส่ชื่อภาษาไทยและภาษาอังกฤษให้ทุกตารางเมื่อมีหลายตาราง",
                en: "Enter Thai and English names for every table when the season has multiple tables.",
              },
        });
        return;
      }
      submission.push({
        id: table.id,
        name: table.name,
        fixtureSeasonId: table.fixtureSeasonId,
        ...parsed.value,
      });
    }

    setResult(null);
    startTransition(async () => {
      try {
        const response = await saveSeasonTablesAction(
          competitionSlug,
          seasonSlug,
          revision,
          submission,
          reason,
        );
        if (!response.ok) {
          setResult({ success: false, message: response.message });
          return;
        }
        const saved = submission.map(toTableDraft);
        setBaseline(saved);
        setTables(saved);
        setRevision(response.revision);
        setReason("");
        setResult({ success: true });
      } catch {
        setResult({ success: false, message: saveError });
      }
    });
  }

  return (
    <div className={styles.workspace} aria-busy={pending}>
      <section
        className={`${admin.panel} ${styles.catalog}`}
        aria-labelledby={`${selectorId}-title`}
      >
        <h2 id={`${selectorId}-title`}>{t("ตารางคะแนนของฤดูกาล")}</h2>
        <div className={styles.tableControls}>
          <div className={styles.field}>
            <label htmlFor={selectorId}>{t("ตารางที่จะแก้ไข")}</label>
            <Select<string>
              value={selected?.id ?? null}
              onValueChange={(id) => id && setSelectedId(id)}
              disabled={pending || tables.length === 0}
            >
              <SelectTrigger id={selectorId} className={admin.urlSelectTrigger}>
                <SelectValue data-localize="off" placeholder="—" />
              </SelectTrigger>
              <SelectContent
                data-localize="off"
                align="start"
                alignItemWithTrigger={false}
              >
                {tables.map((table, index) => (
                  <SelectItem key={table.id} value={table.id}>
                    {table.name?.[language] ??
                      (language === "th"
                        ? `ตาราง ${index + 1}`
                        : `Table ${index + 1}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className={styles.catalogActions}>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => setSettings({})}
            >
              <Plus aria-hidden="true" />
              {t("เพิ่มตาราง")}
            </Button>
            {selected && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending}
                  onClick={() => setSettings({ tableId: selected.id })}
                >
                  {t("ตั้งค่าตาราง")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  disabled={pending || selectedIndex === 0}
                  onClick={() => moveTable(-1)}
                  title={t("เลื่อนตารางขึ้น")}
                  aria-label={t("เลื่อนตารางขึ้น")}
                >
                  <ArrowUp aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  disabled={pending || selectedIndex === tables.length - 1}
                  onClick={() => moveTable(1)}
                  title={t("เลื่อนตารางลง")}
                  aria-label={t("เลื่อนตารางลง")}
                >
                  <ArrowDown aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={pending}
                  onClick={removeTable}
                >
                  <Trash2 aria-hidden="true" />
                  {t("นำตารางออก")}
                </Button>
              </>
            )}
          </div>
        </div>
        {tables.length === 0 && (
          <p className={admin.hint}>
            {t("เพิ่มตารางเพื่อเริ่มกรอกคะแนนของฤดูกาล")}
          </p>
        )}
      </section>

      {selected && (
        <StandingsTableEditor
          key={selected.id}
          draft={selected.draft}
          baseline={selectedBaseline?.draft}
          editableTeams
          fixture={
            selected.fixtureSeasonId
              ? fixtures[selected.fixtureSeasonId]
              : undefined
          }
          onChange={updateDraft}
          pending={pending}
          saved={Boolean(selectedBaseline)}
          tableName={selected.name}
        />
      )}

      <div className={editor.saveBar}>
        {dirty && (
          <label className={editor.reason}>
            {t("เหตุผลในการแก้ไขตารางคะแนน (ไม่บังคับ)")}
            <Input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={500}
              disabled={pending}
            />
          </label>
        )}
        {result && (
          <div role={result.success ? "status" : "alert"}>
            <AdminNotice tone={result.success ? "success" : "danger"}>
              {result.success
                ? t("บันทึกตารางคะแนนแล้ว")
                : result.message[language]}
            </AdminNotice>
          </div>
        )}
        <div className={editor.saveActions}>
          {dirty && (
            <span className={editor.dirtySummary}>
              {t("ยังไม่ได้บันทึกการเปลี่ยนแปลง")}
            </span>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={!dirty || pending}
            onClick={discard}
          >
            {t("ยกเลิกการแก้ไขฤดูกาล")}
          </Button>
          <AdminActionButton
            type="button"
            pending={pending}
            pendingLabel="กำลังบันทึกตารางคะแนน…"
            disabled={!dirty}
            onClick={save}
          >
            บันทึกตารางคะแนนฤดูกาล
          </AdminActionButton>
        </div>
      </div>

      {settings && (
        <TableSettingsDialog
          key={settings.tableId ?? "new"}
          table={tables.find((table) => table.id === settings.tableId)}
          fixtures={data.fixtures}
          onClose={() => setSettings(null)}
          onSave={applyTableSettings}
        />
      )}
    </div>
  );
}

function TableSettingsDialog({
  table,
  fixtures,
  onClose,
  onSave,
}: {
  table?: TableDraft;
  fixtures: AdminStandingsWorkspace["fixtures"];
  onClose: () => void;
  onSave: (changes: TableSettings, table?: TableDraft) => Promise<void>;
}) {
  const { language, translate: t } = useLanguage();
  const [fixtureId, setFixtureId] = useState(
    table?.fixtureSeasonId ?? "manual",
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const fixtureFieldId = useId();
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !pending && onClose()}
      disablePointerDismissal
    >
      <DialogContent className="product-dialog" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{t(table ? "ตั้งค่าตาราง" : "เพิ่มตาราง")}</DialogTitle>
        </DialogHeader>
        <form
          className={styles.form}
          onSubmit={(event) => {
            event.preventDefault();
            if (pending) return;
            const form = new FormData(event.currentTarget);
            const th = String(form.get("nameTh") ?? "").trim();
            const en = String(form.get("nameEn") ?? "").trim();
            if (Boolean(th) !== Boolean(en)) {
              setError(
                t("กรอกชื่อทั้งสองภาษา หรือเว้นทั้งสองช่องไว้สำหรับตารางเดียว"),
              );
              return;
            }
            setError(null);
            startTransition(async () => {
              try {
                await onSave(
                  {
                    name: th ? { th, en } : null,
                    fixtureSeasonId:
                      fixtureId === "manual" ? undefined : fixtureId,
                  },
                  table,
                );
              } catch {
                setError(t("โหลดข้อมูลการแข่งขันไม่สำเร็จ กรุณาลองอีกครั้ง"));
              }
            });
          }}
        >
          <fieldset className={styles.fields} disabled={pending}>
            <label className={styles.field}>
              {t("ชื่อตารางภาษาไทย")}
              <Input
                name="nameTh"
                className={styles.control}
                defaultValue={table?.name?.th}
                maxLength={120}
              />
            </label>
            <label className={styles.field}>
              {t("ชื่อตารางภาษาอังกฤษ")}
              <Input
                name="nameEn"
                className={styles.control}
                defaultValue={table?.name?.en}
                maxLength={120}
              />
            </label>
            <div className={styles.field}>
              <label htmlFor={fixtureFieldId}>
                {t("ฤดูกาลสำหรับใช้ผลการแข่งขัน")}
              </label>
              <Select<string>
                value={fixtureId}
                onValueChange={(value) => value && setFixtureId(value)}
                disabled={pending}
              >
                <SelectTrigger
                  id={fixtureFieldId}
                  className={admin.urlSelectTrigger}
                >
                  <SelectValue data-localize="off" />
                </SelectTrigger>
                <SelectContent
                  data-localize="off"
                  align="start"
                  alignItemWithTrigger={false}
                >
                  <SelectItem value="manual">{t("กรอกผลเอง")}</SelectItem>
                  {fixtures.map((fixture) => (
                    <SelectItem key={fixture.id} value={fixture.id}>
                      {fixture.name[language]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </fieldset>
          {error && <AdminNotice tone="danger">{error}</AdminNotice>}
          <DialogFooter className="modal-actions border-t-0">
            <DialogClose
              render={
                <Button type="button" variant="outline" disabled={pending} />
              }
            >
              {t("ยกเลิกการตั้งค่าตาราง")}
            </DialogClose>
            <AdminActionButton
              pending={pending}
              pendingLabel="กำลังโหลดข้อมูลการแข่งขัน…"
            >
              ใช้การตั้งค่าตาราง
            </AdminActionButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
