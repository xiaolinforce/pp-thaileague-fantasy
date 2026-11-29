"use client";

import { useState, useTransition } from "react";
import { useLanguage } from "@/components/fantasy/i18n";
import type { getThaiLeagueClubOptions } from "@/data/thai-football";
import type { thaiFootballMatches } from "@/db/schema";
import { footballFlagCodes } from "@/lib/football-flags";
import { thaiFootballStatuses } from "@/lib/thai-football-form";
import { AdminActionButton } from "../admin-action-button";
import { AdminNotice } from "../components";
import { saveThaiFootballMatch } from "./actions";
import styles from "./editor.module.css";

type Match = Omit<
  typeof thaiFootballMatches.$inferSelect,
  "sourceKey" | "createdAt" | "updatedAt"
>;
type Clubs = Awaited<ReturnType<typeof getThaiLeagueClubOptions>>;

function TeamFields({
  side,
  match,
  teams,
}: {
  side: "home" | "away";
  match: Match | null;
  teams: Clubs;
}) {
  const { language, translate: t } = useLanguage();
  const [kind, setKind] = useState(match?.[`${side}Kind`] ?? "club");
  const [countryCode, setCountryCode] = useState(
    match?.[`${side}CountryCode`] ?? "th",
  );
  const region = new Intl.DisplayNames([language === "th" ? "th" : "en"], {
    type: "region",
  });
  const otherCodes: Record<string, [string, string]> = {
    "gb-eng": ["อังกฤษ", "England"],
    "gb-nir": ["ไอร์แลนด์เหนือ", "Northern Ireland"],
    "gb-sct": ["สกอตแลนด์", "Scotland"],
    "gb-wls": ["เวลส์", "Wales"],
    xk: ["โคโซโว", "Kosovo"],
    sh: ["เซนต์เฮเลนา", "Saint Helena"],
  };
  const countries = footballFlagCodes
    .map((code) => ({
      code,
      label:
        otherCodes[code]?.[language === "th" ? 0 : 1] ??
        region.of(code.toUpperCase()) ??
        code.toUpperCase(),
    }))
    .sort((a, b) => a.label.localeCompare(b.label, language));
  return (
    <fieldset className={styles.fields}>
      <legend>{t(side === "home" ? "ทีมเหย้า" : "ทีมเยือน")}</legend>
      <label>
        {t("ประเภททีม")}
        <select
          name={`${side}Kind`}
          value={kind}
          onChange={(event) =>
            setKind(event.target.value === "national" ? "national" : "club")
          }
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
          onChange={(event) => setCountryCode(event.target.value)}
        >
          {countries.map(({ code, label }) => (
            <option key={code} value={code}>
              {label} ({code.toUpperCase()})
            </option>
          ))}
        </select>
      </label>
      {kind === "club" && countryCode === "th" ? (
        <label className={styles.full}>
          {t("ลิงก์สโมสรไทยลีกเพื่อใช้สีประจำทีม")}
          <select
            name={`${side}ClubId`}
            defaultValue={match?.[`${side}ClubId`] ?? ""}
          >
            <option value="">{t("ใช้วงกลมสีเทา")}</option>
            {teams.map((club) => (
              <option key={club.id} value={club.id}>
                {language === "th" ? club.nameTh : club.nameEn}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <label>
        {t("ชื่อทีมภาษาไทย")}
        <input
          name={`${side}Name`}
          defaultValue={match?.[`${side}Name`] ?? ""}
          maxLength={160}
        />
      </label>
      <label>
        {t("ชื่อทีมภาษาอังกฤษ")}
        <input
          name={`${side}NameEn`}
          defaultValue={match?.[`${side}NameEn`] ?? ""}
          maxLength={160}
        />
      </label>
    </fieldset>
  );
}

export function MatchEditor({
  id,
  match,
  teams,
  month,
}: {
  id: string;
  match: Match | null;
  teams: Clubs;
  month: string;
}) {
  const [status, setStatus] = useState(
    match?.status === "time_tbc" ? "scheduled" : (match?.status ?? "scheduled"),
  );
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const { translate: t } = useLanguage();
  const details = [
    ["competition", "ชื่อรายการแข่งขัน"],
    ["competitionEn", "ชื่อรายการภาษาอังกฤษ"],
    ["round", "รอบการแข่งขัน"],
    ["roundEn", "รอบการแข่งขันภาษาอังกฤษ"],
    ["venue", "สนาม"],
    ["venueEn", "สนามภาษาอังกฤษ"],
  ] as const;
  const scores = [
    ["homeScore", "ประตูทีมเหย้า"],
    ["awayScore", "ประตูทีมเยือน"],
    ["homePenalties", "จุดโทษทีมเหย้า"],
    ["awayPenalties", "จุดโทษทีมเยือน"],
  ] as const;
  return (
    <form
      className={styles.editor}
      onSubmit={(event) => {
        event.preventDefault();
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
      <fieldset className={styles.fields} disabled={pending}>
        <legend>{t("กำหนดการแข่งขัน")}</legend>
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
          />
        </label>
        <label className={styles.full}>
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
        {details.map(([name, label]) => (
          <label key={name}>
            {t(label)}
            <input
              name={name}
              defaultValue={match?.[name] ?? ""}
              maxLength={160}
              required={name === "competition"}
            />
          </label>
        ))}
        <label className={styles.full}>
          {t("ลิงก์แหล่งข้อมูล")}
          <input
            type="url"
            name="sourceUrl"
            defaultValue={match?.sourceUrl ?? ""}
            maxLength={2048}
          />
        </label>
      </fieldset>
      <TeamFields side="home" match={match} teams={teams} />
      <TeamFields side="away" match={match} teams={teams} />
      <p>{t("กรอกชื่อทีมอย่างน้อยหนึ่งภาษา หรือเลือกสโมสรไทยลีก")}</p>
      {status === "finished" ? (
        <fieldset className={styles.fields} disabled={pending}>
          <legend>{t("ผลการแข่งขัน")}</legend>
          {scores.map(([name, label]) => (
            <label key={name}>
              {t(label)}
              <input
                name={name}
                type="number"
                min="0"
                max="99"
                step="1"
                defaultValue={match?.[name] ?? ""}
                required={name.endsWith("Score")}
              />
            </label>
          ))}
        </fieldset>
      ) : null}
      {error ? <AdminNotice title={t(error)} tone="danger" /> : null}
      <AdminActionButton pending={pending}>บันทึกแมตช์</AdminActionButton>
    </form>
  );
}
