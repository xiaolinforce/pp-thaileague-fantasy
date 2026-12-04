"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type ReactNode } from "react";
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
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { getAdminStandingsCatalog } from "@/data/standings-catalog";
import type { LocalizedText } from "@/lib/competition-types";
import {
  AdminActionButton,
  AdminPendingIndicator,
} from "../admin-action-button";
import { AdminNotice } from "../components";
import admin from "../admin.module.css";
import {
  saveCompetitionAction,
  saveSeasonAction,
  setDefaultStandingsSeasonAction,
} from "./actions";
import { standingsHref } from "./catalog-copy";
import styles from "./catalog.module.css";

type Catalog = Awaited<ReturnType<typeof getAdminStandingsCatalog>>;
type Competition = Catalog[number];
type Season = Competition["seasons"][number];
type SaveAction = (data: FormData) => ReturnType<typeof saveCompetitionAction>;

export function CatalogControls({
  catalog,
  competition,
  season,
}: {
  catalog: Catalog;
  competition: Competition | undefined;
  season: Season | undefined;
}) {
  const { translate: t, language } = useLanguage();
  const router = useRouter();
  const [navigating, startTransition] = useTransition();
  const [settingDefault, startDefaultTransition] = useTransition();
  const pending = navigating || settingDefault;
  const selectionKey = `${competition?.slug ?? ""}:${season?.slug ?? ""}`;
  const [savedSelection, setSavedSelection] = useState<string | null>(null);
  const [defaultError, setDefaultError] = useState<LocalizedText | null>(null);
  const { requestNavigation } = useNavigationBlocker();
  const onSaved = () => setSavedSelection(selectionKey);

  function navigate(slug: string, nextSeason: string | null) {
    const href = standingsHref(slug, nextSeason, true);
    if (!pending && requestNavigation({ preventDefault() {} }, href)) {
      setSavedSelection(null);
      setDefaultError(null);
      startTransition(() => router.push(href));
    }
  }

  function setDefault() {
    if (!competition || !season || pending) return;
    setDefaultError(null);
    setSavedSelection(null);
    startDefaultTransition(async () => {
      try {
        const result = await setDefaultStandingsSeasonAction(
          competition.slug,
          season.slug,
        );
        if (result.ok) onSaved();
        else setDefaultError(result.message);
      } catch {
        setDefaultError({
          th: "บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง",
          en: "Could not save. Please try again.",
        });
      }
    });
  }

  return (
    <section
      className={`${admin.panel} ${styles.catalog}`}
      aria-label={t("จัดการตารางคะแนน")}
    >
      <div className={styles.controls} aria-busy={pending}>
        <CatalogSelect
          label={t("รายการแข่งขัน")}
          value={competition?.slug}
          pending={pending}
          options={catalog.map((item) => ({
            value: item.slug,
            label: item.name[language],
          }))}
          onChange={(value) => navigate(value, null)}
        />
        <CatalogSelect
          label={t("ฤดูกาล")}
          value={season?.slug}
          pending={pending}
          options={(competition?.seasons ?? []).map((item) => ({
            value: item.slug,
            label: item.label,
          }))}
          onChange={(value) => competition && navigate(competition.slug, value)}
        />
      </div>
      <div className={styles.catalogActions}>
        <CatalogEditDialog
          label="เพิ่มรายการแข่งขัน"
          action={saveCompetitionAction.bind(null, null)}
          onSaved={onSaved}
          disabled={pending}
        >
          <CompetitionFields />
        </CatalogEditDialog>
        {competition ? (
          <>
            <CatalogEditDialog
              key={`edit:${competition.slug}`}
              label="แก้ไขรายการแข่งขัน"
              action={saveCompetitionAction.bind(null, competition.slug)}
              onSaved={onSaved}
              disabled={pending}
            >
              <CompetitionFields competition={competition} />
            </CatalogEditDialog>
            <CatalogEditDialog
              key={`add-season:${competition.slug}`}
              label="เพิ่มฤดูกาล"
              action={saveSeasonAction.bind(null, competition.slug, null)}
              onSaved={onSaved}
              disabled={pending}
            >
              <SeasonFields competition={competition} />
            </CatalogEditDialog>
            {season ? (
              <CatalogEditDialog
                key={selectionKey}
                label="ตั้งค่าฤดูกาล"
                action={saveSeasonAction.bind(
                  null,
                  competition.slug,
                  season.slug,
                )}
                onSaved={onSaved}
                disabled={pending}
              >
                <SeasonFields competition={competition} season={season} />
              </CatalogEditDialog>
            ) : null}
            {season?.isPublished && !season.isFeatured && (
              <AdminActionButton
                type="button"
                className="secondary-button"
                pending={settingDefault}
                disabled={navigating}
                onClick={setDefault}
                pendingLabel="กำลังตั้งค่าตารางเริ่มต้น…"
              >
                ตั้งเป็นตารางเริ่มต้น
              </AdminActionButton>
            )}
          </>
        ) : null}
      </div>
      {season ? (
        <p className={admin.hint}>
          {t(season.isPublished ? "เผยแพร่แล้ว" : "ฉบับร่าง")}
          {season.isCurrent ? ` · ${t("ฤดูกาลปัจจุบัน")}` : null}
          {season.isFeatured ? ` · ${t("ค่าเริ่มต้นหน้าตารางคะแนน")}` : null}
        </p>
      ) : competition ? (
        <p className={admin.hint}>
          {t("เพิ่มฤดูกาลเพื่อเริ่มแก้ไขตารางคะแนน")}
        </p>
      ) : null}
      {defaultError ? (
        <div role="alert">
          <AdminNotice tone="danger">{defaultError[language]}</AdminNotice>
        </div>
      ) : null}
      {savedSelection === selectionKey ? (
        <div role="status">
          <AdminNotice tone="success">{t("บันทึกการตั้งค่าแล้ว")}</AdminNotice>
        </div>
      ) : null}
    </section>
  );
}

function CatalogSelect({
  label,
  value,
  pending,
  options,
  onChange,
}: {
  label: string;
  value?: string;
  pending: boolean;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className={styles.field}>
      <span id={id}>{label}</span>
      <Select<string>
        value={value ?? null}
        disabled={pending || options.length === 0}
        onValueChange={(next) => next && next !== value && onChange(next)}
      >
        <SelectTrigger className={admin.urlSelectTrigger} aria-labelledby={id}>
          <SelectValue data-localize="off" placeholder="—" />
          {pending ? <AdminPendingIndicator /> : null}
        </SelectTrigger>
        <SelectContent
          align="start"
          alignItemWithTrigger={false}
          data-localize="off"
        >
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function CatalogEditDialog({
  label,
  action,
  onSaved,
  disabled,
  children,
}: {
  label: string;
  action: SaveAction;
  onSaved: () => void;
  disabled: boolean;
  children: ReactNode;
}) {
  const { translate: t, language } = useLanguage();
  const router = useRouter();
  const { requestNavigation } = useNavigationBlocker();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<LocalizedText | null>(null);

  return (
    <Dialog
      open={open}
      disablePointerDismissal
      onOpenChange={(value) => {
        if (!pending) {
          setOpen(value);
          if (value) setError(null);
        }
      }}
    >
      <DialogTrigger
        render={
          <Button
            type="button"
            variant="outline"
            className={styles.control}
            disabled={disabled}
          />
        }
      >
        {t(label)}
      </DialogTrigger>
      <DialogContent className="product-dialog" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{t(label)}</DialogTitle>
        </DialogHeader>
        <form
          className={styles.form}
          aria-busy={pending}
          onSubmit={(event) => {
            event.preventDefault();
            if (pending) return;
            const data = new FormData(event.currentTarget);
            setError(null);
            startTransition(async () => {
              try {
                const result = await action(data);
                if (!result.ok) {
                  setError(result.message);
                  return;
                }
                setOpen(false);
                onSaved();
                if (
                  result.href &&
                  requestNavigation({ preventDefault() {} }, result.href)
                ) {
                  router.push(result.href);
                }
              } catch {
                setError({
                  th: "บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง",
                  en: "Could not save. Please try again.",
                });
              }
            });
          }}
        >
          <fieldset className={styles.fields} disabled={pending}>
            {children}
          </fieldset>
          {error ? (
            <AdminNotice tone="danger">{error[language]}</AdminNotice>
          ) : null}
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
              pendingLabel="กำลังบันทึกการตั้งค่าตาราง…"
            >
              บันทึกการตั้งค่าตาราง
            </AdminActionButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SlugField({
  label,
  value,
  placeholder,
}: {
  label: string;
  value?: string;
  placeholder: string;
}) {
  const { translate: t } = useLanguage();
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  return (
    <div className={styles.field}>
      <label htmlFor={inputId}>{t(label)}</label>
      <Input
        id={inputId}
        className={styles.control}
        name="slug"
        defaultValue={value}
        placeholder={placeholder}
        aria-describedby={value ? undefined : hintId}
        pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
        maxLength={64}
        autoCapitalize="off"
        spellCheck={false}
        readOnly={Boolean(value)}
        required
      />
      {value ? null : (
        <span className={admin.hint} id={hintId}>
          {t(
            "ใช้ตัวอักษรอังกฤษพิมพ์เล็ก ตัวเลข และขีดกลาง เช่น thai-league-2 หรือ 2025-26 รหัสนี้ใช้ในลิงก์",
          )}
        </span>
      )}
    </div>
  );
}

function CompetitionFields({ competition }: { competition?: Competition }) {
  const { translate: t } = useLanguage();
  return (
    <>
      <SlugField
        label="รหัสรายการแข่งขัน"
        value={competition?.slug}
        placeholder="thai-league-2"
      />
      <label className={styles.field}>
        {t("ชื่อรายการภาษาไทย")}
        <Input
          className={styles.control}
          name="nameTh"
          defaultValue={competition?.name.th}
          maxLength={120}
          required
        />
      </label>
      <label className={styles.field}>
        {t("ชื่อรายการภาษาอังกฤษ")}
        <Input
          className={styles.control}
          name="nameEn"
          defaultValue={competition?.name.en}
          maxLength={120}
          required
        />
      </label>
    </>
  );
}

function SeasonFields({
  competition,
  season,
}: {
  competition: Competition;
  season?: Season;
}) {
  const { language, translate: t } = useLanguage();
  const [published, setPublished] = useState(season?.isPublished ?? false);
  const [current, setCurrent] = useState(season?.isCurrent ?? false);
  const hasTable = Boolean(season?.rowCount);
  const isDefault = season?.isFeatured ?? false;
  return (
    <>
      <p data-localize="off" className={admin.hint}>
        {competition.name[language]}
      </p>
      <SlugField
        label="รหัสฤดูกาล"
        value={season?.slug}
        placeholder="2025-26"
      />
      <label className={styles.field}>
        {t("ชื่อฤดูกาลที่แสดง")}
        <Input
          className={styles.control}
          name="label"
          defaultValue={season?.label}
          placeholder="2025/26"
          maxLength={40}
          required
        />
      </label>
      <label className={styles.toggle}>
        <Switch
          checked={published}
          disabled={(!hasTable && !season?.isPublished) || isDefault}
          onCheckedChange={(value) => {
            setPublished(value);
            if (!value) setCurrent(false);
          }}
        />
        {t("เผยแพร่บนหน้าตารางคะแนน")}
      </label>
      <input
        type="hidden"
        name="isPublished"
        value={published ? "yes" : "no"}
      />
      <label className={styles.toggle}>
        <Switch
          checked={current}
          disabled={!published}
          onCheckedChange={setCurrent}
        />
        {t("ฤดูกาลปัจจุบัน")}
      </label>
      <input type="hidden" name="isCurrent" value={current ? "yes" : "no"} />
      {!hasTable ? (
        <p className={admin.hint}>
          {t("บันทึกตารางคะแนนก่อนเปิดเผยแพร่หรือตั้งเป็นฤดูกาลปัจจุบัน")}
        </p>
      ) : null}
      {isDefault ? (
        <p className={admin.hint}>
          {t("หากต้องการยกเลิกการเผยแพร่ ให้ตั้งตารางอื่นเป็นค่าเริ่มต้นก่อน")}
        </p>
      ) : null}
    </>
  );
}
