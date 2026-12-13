"use client";

import {
  useEffect,
  useId,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import { useLanguage } from "@/components/fantasy/i18n";
import { useNavigationBlocker } from "@/components/fantasy/navigation-blocker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  getThaiFootballExternalTeamOptions,
  getThaiLeagueClubOptions,
} from "@/data/thai-football";
import type { thaiFootballMatches } from "@/db/schema";
import { footballFlagCodes } from "@/lib/football-flags";
import { thaiFootballStatuses } from "@/lib/thai-football-form";
import { AdminActionButton } from "../admin-action-button";
import admin from "../admin.module.css";
import { AdminNotice } from "../components";
import { saveThaiFootballMatch } from "./actions";
import styles from "./editor.module.css";

type Match = Omit<
  typeof thaiFootballMatches.$inferSelect,
  "sourceKey" | "createdAt" | "updatedAt"
>;
type Clubs = Awaited<ReturnType<typeof getThaiLeagueClubOptions>>;
type ExternalTeams = Awaited<
  ReturnType<typeof getThaiFootballExternalTeamOptions>
>;
type Side = "home" | "away";

const otherCodes: Record<string, [string, string]> = {
  "gb-eng": ["อังกฤษ", "England"],
  "gb-nir": ["ไอร์แลนด์เหนือ", "Northern Ireland"],
  "gb-sct": ["สกอตแลนด์", "Scotland"],
  "gb-wls": ["เวลส์", "Wales"],
  xk: ["โคโซโว", "Kosovo"],
  sh: ["เซนต์เฮเลนา", "Saint Helena"],
};

const subscribe = () => () => {};

/**
 * Server and browser ICU data name and sort regions differently, so the full
 * list renders only after hydration to avoid an option-order mismatch.
 */
function useCountries() {
  const { language } = useLanguage();
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  if (!hydrated) return null;
  const region = new Intl.DisplayNames([language === "th" ? "th" : "en"], {
    type: "region",
  });
  return footballFlagCodes
    .map((code) => ({
      code,
      label:
        otherCodes[code]?.[language === "th" ? 0 : 1] ??
        region.of(code.toUpperCase()) ??
        code.toUpperCase(),
    }))
    .sort((a, b) => a.label.localeCompare(b.label, language));
}

function TeamFields({
  side,
  match,
  teams,
  externalTeams,
  countries,
  pending,
  onChange,
}: {
  side: Side;
  match: Match | null;
  teams: Clubs;
  externalTeams: ExternalTeams;
  countries: ReturnType<typeof useCountries>;
  pending: boolean;
  onChange: () => void;
}) {
  const selectorLabel = useId();
  const { language, translate: t } = useLanguage();
  const [kind, setKind] = useState(match?.[`${side}Kind`] ?? "club");
  const [countryCode, setCountryCode] = useState(
    match?.[`${side}CountryCode`] ?? "th",
  );
  const [clubId, setClubId] = useState(match?.[`${side}ClubId`] ?? "");
  const initialTeamId = match?.[`${side}ExternalTeamId`] ?? null;
  const [externalTeamId, setExternalTeamId] = useState(initialTeamId);
  const thaiClub = kind === "club" && countryCode === "th";
  const club = thaiClub ? teams.find((item) => item.id === clubId) : undefined;
  const availableTeams = club
    ? []
    : externalTeams.filter(
        (team) => team.kind === kind && team.countryCode === countryCode,
      );
  const externalTeam = availableTeams.find(
    (team) => team.id === externalTeamId,
  );
  const keepMatchNames = (externalTeam?.id ?? null) === initialTeamId;
  const isLegacyUnlinkedSide =
    match &&
    !match[`${side}ClubId`] &&
    !initialTeamId &&
    match[`${side}CountryCode`] === countryCode &&
    match[`${side}Kind`] === kind;
  return (
    <fieldset className={styles.team}>
      <legend>{t(side === "home" ? "ทีมเหย้า" : "ทีมเยือน")}</legend>
      <div className={styles.pair}>
        <label>
          {t("ประเภททีม")}
          <select
            name={`${side}Kind`}
            value={kind}
            onChange={(event) => {
              setKind(event.target.value === "national" ? "national" : "club");
              setExternalTeamId(null);
            }}
          >
            <option value="club">{t("สโมสร")}</option>
            <option value="national">{t("ทีมชาติ")}</option>
          </select>
        </label>
        <label>
          {t("ประเทศ")}
          <select
            name={`${side}CountryCode`}
            value={countryCode}
            onChange={(event) => {
              setCountryCode(event.target.value);
              setExternalTeamId(null);
            }}
          >
            {(countries ?? [{ code: countryCode, label: "" }]).map(
              ({ code, label }) => (
                <option key={code} value={code}>
                  {label
                    ? `${label} (${code.toUpperCase()})`
                    : code.toUpperCase()}
                </option>
              ),
            )}
          </select>
        </label>
      </div>
      {thaiClub ? (
        <label>
          {t("สโมสรไทยลีก (ใช้สีประจำทีม)")}
          <select
            name={`${side}ClubId`}
            value={clubId}
            onChange={(event) => {
              setClubId(event.target.value);
              setExternalTeamId(null);
            }}
          >
            <option value="">{t("ไม่เลือกสโมสรไทยลีก")}</option>
            {teams.map((item) => (
              <option key={item.id} value={item.id}>
                {language === "th" ? item.nameTh : item.nameEn}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {availableTeams.length ? (
        <div className={admin.urlSelect}>
          <span id={selectorLabel}>{t("ทีมที่บันทึกไว้")}</span>
          <Select<string>
            value={externalTeam?.id ?? "new"}
            onValueChange={(value) => {
              setExternalTeamId(value === "new" ? null : value);
              onChange();
            }}
            disabled={pending}
          >
            <SelectTrigger
              aria-labelledby={selectorLabel}
              className={admin.urlSelectTrigger}
            >
              <SelectValue data-localize="off" />
            </SelectTrigger>
            <SelectContent align="start" alignItemWithTrigger={false}>
              <SelectItem className={admin.urlSelectOption} value="new">
                {t("กรอกชื่อทีมเอง")}
              </SelectItem>
              {availableTeams.map((team) => (
                <SelectItem
                  className={admin.urlSelectOption}
                  key={team.id}
                  value={team.id}
                >
                  <span data-localize="off">
                    {language === "th"
                      ? team.nameTh || team.nameEn
                      : team.nameEn || team.nameTh}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {externalTeam ? (
            <>
              <input
                type="hidden"
                name={`${side}ExternalTeamId`}
                value={externalTeam.id}
              />
              <p className={styles.note}>
                {t("รหัสทีมสำหรับนำเข้า JSON")}{" "}
                <bdi className={styles.teamId} data-localize="off">
                  {externalTeam.id}
                </bdi>
              </p>
            </>
          ) : null}
        </div>
      ) : null}
      <div
        key={`full-names-${externalTeam?.id ?? "free-text"}`}
        className={styles.names}
      >
        <label>
          {t("ชื่อทีมภาษาไทย")}
          <Input
            name={`${side}Name`}
            defaultValue={keepMatchNames ? (match?.[`${side}Name`] ?? "") : ""}
            placeholder={club?.nameTh ?? externalTeam?.nameTh ?? undefined}
            maxLength={160}
          />
        </label>
        <label>
          {t("ชื่อทีมภาษาอังกฤษ")}
          <Input
            name={`${side}NameEn`}
            defaultValue={
              keepMatchNames ? (match?.[`${side}NameEn`] ?? "") : ""
            }
            placeholder={club?.nameEn ?? externalTeam?.nameEn ?? undefined}
            maxLength={160}
          />
        </label>
      </div>
      {club || externalTeam ? (
        <p className={styles.note}>
          {t("เว้นชื่อว่างไว้เพื่อใช้ชื่อทีมที่เลือก")}
        </p>
      ) : null}
      {!club ? (
        <ShortNameFields
          key={`short-names-${externalTeam?.id ?? "free-text"}`}
          side={side}
          team={externalTeam}
          requiredOnCreate={!isLegacyUnlinkedSide}
        />
      ) : null}
    </fieldset>
  );
}

function ShortNameFields({
  side,
  team,
  requiredOnCreate,
}: {
  side: Side;
  team?: ExternalTeams[number];
  requiredOnCreate: boolean;
}) {
  const { translate: t } = useLanguage();
  const [editing, setEditing] = useState(false);
  const editable = !team || editing;
  const required = editable && (Boolean(team) || requiredOnCreate);
  return (
    <>
      {team ? (
        <Button
          type="button"
          variant="outline"
          className={styles.editShortName}
          onClick={() => setEditing(!editing)}
        >
          {t(editing ? "ยกเลิกการแก้ชื่อสั้น" : "แก้ไขชื่อสั้นของทีม")}
        </Button>
      ) : null}
      {team && editing ? (
        <input
          type="hidden"
          name={`${side}ExternalTeamRevision`}
          value={team.revision}
        />
      ) : null}
      <div key={String(editable)} className={styles.pair}>
        <label>
          {t("ชื่อสั้นภาษาไทย")}
          <Input
            name={editable ? `${side}ShortNameTh` : undefined}
            defaultValue={team?.shortNameTh ?? ""}
            readOnly={!editable}
            required={required}
            maxLength={80}
          />
        </label>
        <label>
          {t("ชื่อสั้นภาษาอังกฤษ")}
          <Input
            name={editable ? `${side}ShortNameEn` : undefined}
            defaultValue={team?.shortNameEn ?? ""}
            readOnly={!editable}
            required={required}
            maxLength={80}
          />
        </label>
      </div>
      {editing ? (
        <p className={styles.note}>
          {t("การแก้ชื่อสั้นมีผลกับทุกแมตช์ที่ใช้ทีมนี้")}
        </p>
      ) : null}
    </>
  );
}

export function MatchEditor({
  id,
  match,
  teams,
  externalTeams,
  month,
}: {
  id: string;
  match: Match | null;
  teams: Clubs;
  externalTeams: ExternalTeams;
  month: string;
}) {
  const [status, setStatus] = useState(
    match?.status === "time_tbc" ? "scheduled" : (match?.status ?? "scheduled"),
  );
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  const [pending, startTransition] = useTransition();
  const { translate: t } = useLanguage();
  const { setNavigationBlocked } = useNavigationBlocker();
  const countries = useCountries();

  function markDirty() {
    setDirty(true);
    setError("");
  }

  useEffect(() => {
    setNavigationBlocked(dirty || pending);
    return () => setNavigationBlocked(false);
  }, [dirty, pending, setNavigationBlocked]);
  // Stacked layouts put the editor above the list; bring a selected match into view.
  const selectedId = match?.id;
  useEffect(() => {
    if (selectedId && window.matchMedia("(max-width: 1100px)").matches)
      document.getElementById("match-editor")?.scrollIntoView();
  }, [selectedId]);
  useEffect(() => {
    if (!dirty && !pending) return;
    const handler = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty, pending]);

  const details = [
    ["competition", "ชื่อรายการแข่งขัน", "ชื่อรายการภาษาอังกฤษ"],
    ["round", "รอบการแข่งขัน", "รอบการแข่งขันภาษาอังกฤษ"],
    ["venue", "สนามแข่งขัน", "สนามภาษาอังกฤษ"],
  ] as const;
  const scores = [
    ["homeScore", "ประตูทีมเหย้า", "awayScore", "ประตูทีมเยือน"],
    [
      "homePenalties",
      "ดวลจุดโทษ ทีมเหย้า",
      "awayPenalties",
      "ดวลจุดโทษ ทีมเยือน",
    ],
  ] as const;
  const scoreInput = (name: (typeof scores)[number][0 | 2]) => (
    <input
      name={name}
      type="number"
      inputMode="numeric"
      min="0"
      max="99"
      step="1"
      defaultValue={match?.[name] ?? ""}
      required={name.endsWith("Score")}
    />
  );

  return (
    <form
      className={styles.editor}
      onChange={markDirty}
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        setError("");
        const data = new FormData(event.currentTarget);
        startTransition(async () => {
          const result = await saveThaiFootballMatch(
            id,
            match?.revision ?? null,
            data,
          );
          setError(result.error);
        });
      }}
    >
      <fieldset className={styles.body} disabled={pending}>
        <section className={styles.section} aria-labelledby={`${id}-teams`}>
          <h3 id={`${id}-teams`}>{t("ทีมที่แข่งขัน")}</h3>
          <p className={styles.note}>
            {t(
              "เลือกทีมที่มีอยู่ หรือกรอกชื่อเต็มอย่างน้อยหนึ่งภาษาและชื่อสั้นทั้งสองภาษาเมื่อเพิ่มทีมใหม่",
            )}
          </p>
          <div className={styles.teams}>
            <TeamFields
              side="home"
              match={match}
              teams={teams}
              externalTeams={externalTeams}
              countries={countries}
              pending={pending}
              onChange={markDirty}
            />
            <TeamFields
              side="away"
              match={match}
              teams={teams}
              externalTeams={externalTeams}
              countries={countries}
              pending={pending}
              onChange={markDirty}
            />
          </div>
        </section>

        <section className={styles.section} aria-labelledby={`${id}-time`}>
          <h3 id={`${id}-time`}>{t("วัน เวลา และสถานะ")}</h3>
          <div className={styles.grid}>
            <label>
              {t("วันที่แข่งขัน")}
              <input
                type="date"
                name="matchDate"
                defaultValue={match?.matchDate ?? `${month}-01`}
                required
              />
            </label>
            <label>
              {t("เวลาแข่งขัน (เวลาไทย)")}
              <input
                type="time"
                name="kickoffTime"
                defaultValue={match?.kickoffTime ?? ""}
                aria-describedby={`${id}-time-note`}
              />
              <span id={`${id}-time-note`} className={styles.note}>
                {t("เว้นว่างหากยังไม่ประกาศเวลา")}
              </span>
            </label>
            <label>
              {t("สถานะการแข่งขัน")}
              <select
                name="status"
                value={status}
                onChange={(event) => {
                  const next = thaiFootballStatuses.find(
                    ([value]) => value === event.target.value,
                  );
                  if (next) setStatus(next[0]);
                }}
              >
                {thaiFootballStatuses.map(([value, label]) => (
                  <option key={value} value={value}>
                    {t(label)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        {status === "finished" ? (
          <section
            className={`${styles.section} ${styles.result}`}
            aria-labelledby={`${id}-result`}
          >
            <h3 id={`${id}-result`}>{t("สกอร์และผลดวลจุดโทษ")}</h3>
            {scores.map(([home, homeLabel, away, awayLabel], row) => (
              <div key={home} className={styles.scoreRow}>
                <label>
                  {t(homeLabel)}
                  {scoreInput(home)}
                </label>
                <span aria-hidden="true" className={styles.dash}>
                  –
                </span>
                <label>
                  {t(awayLabel)}
                  {scoreInput(away)}
                </label>
                {row === 1 ? (
                  <p className={styles.note}>
                    {t("กรอกเฉพาะแมตช์ที่ตัดสินด้วยการดวลจุดโทษ")}
                  </p>
                ) : null}
              </div>
            ))}
          </section>
        ) : null}

        <section className={styles.section} aria-labelledby={`${id}-details`}>
          <h3 id={`${id}-details`}>{t("รายการและสนาม")}</h3>
          <div className={styles.grid}>
            {details.map(([name, label, labelEn]) => (
              <div key={name} className={styles.pair}>
                <label>
                  {t(label)}
                  <input
                    name={name}
                    defaultValue={match?.[name] ?? ""}
                    maxLength={160}
                    required={name === "competition"}
                  />
                </label>
                <label>
                  {t(labelEn)}
                  <input
                    name={`${name}En`}
                    defaultValue={match?.[`${name}En`] ?? ""}
                    maxLength={160}
                  />
                </label>
              </div>
            ))}
            <label className={styles.full}>
              {t("ลิงก์แหล่งข้อมูล")}
              <input
                type="url"
                name="sourceUrl"
                defaultValue={match?.sourceUrl ?? ""}
                maxLength={2048}
                placeholder="https://"
              />
            </label>
            <label className={styles.full}>
              {t("ลิงก์คลิปไฮไลท์")}
              <input
                type="url"
                name="highlightUrl"
                defaultValue={match?.highlightUrl ?? ""}
                maxLength={2048}
                placeholder="https://"
              />
            </label>
          </div>
        </section>
      </fieldset>

      <div className={styles.footer}>
        {error ? <AdminNotice title={t(error)} tone="danger" /> : null}
        <div className={styles.footerActions}>
          <AdminActionButton pending={pending} pendingLabel="กำลังบันทึก…">
            {match ? "บันทึกการแก้ไข" : "บันทึกแมตช์"}
          </AdminActionButton>
          <span className={styles.note} role="status">
            {dirty && !pending ? t("มีการแก้ไขที่ยังไม่บันทึก") : ""}
          </span>
        </div>
      </div>
    </form>
  );
}
