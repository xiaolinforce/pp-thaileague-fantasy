"use client";

import { useId, useRef, useState, useTransition } from "react";
import { useLanguage } from "@/components/fantasy/i18n";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import {
  liveProviders,
  providerNames,
  type LiveProvider,
} from "@/lib/live-scores/sources";
import { AdminActionButton } from "../../admin-action-button";
import admin from "../../admin.module.css";
import { AdminHeading } from "../../components";
import { saveLiveScoreTeamAlias } from "./actions";
import { aliasCopy } from "./copy";

type TeamName = { th: string | null; en: string | null };
type Team = TeamName & { value: string; countryCode?: string };
type Alias = {
  id: string;
  provider: LiveProvider;
  team: string;
  name: string;
  providerTeamId: string | null;
  lookupSlug: string | null;
  revision: number;
};
export type AliasSnapshot = Pick<
  Alias,
  "provider" | "name" | "providerTeamId" | "lookupSlug"
> & {
  teamName: TeamName | null;
};
type History = {
  id: string;
  at: string;
  actor: string;
  before: AliasSnapshot | null;
  after: AliasSnapshot;
};
type Language = "th" | "en";

function teamLabel(team: TeamName | null | undefined, language: Language) {
  return team?.[language] ?? team?.th ?? team?.en ?? "—";
}

export function TeamAliasesEditor({
  aliases,
  teams,
  history,
}: {
  aliases: Alias[];
  teams: Team[];
  history: History[];
}) {
  const { language } = useLanguage();
  const copy = aliasCopy[language];
  const [provider, setProvider] = useState<LiveProvider | "all">("all");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Alias | null | undefined>();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<
    "invalid" | "conflict" | "duplicate" | "failed"
  >();
  const [saved, setSaved] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const filterId = useId();
  const teamsById = new Map(teams.map((team) => [team.value, team]));
  const normalizedSearch = search.trim().normalize("NFKC").toLowerCase();
  const rows = aliases.filter((alias) => {
    const team = teamsById.get(alias.team);
    return (
      (provider === "all" || alias.provider === provider) &&
      [
        alias.name,
        alias.providerTeamId,
        alias.lookupSlug,
        team?.th,
        team?.en,
      ].some((field) =>
        field?.normalize("NFKC").toLowerCase().includes(normalizedSearch),
      )
    );
  });

  function open(alias: Alias | null, button: HTMLButtonElement) {
    opener.current = button;
    setError(undefined);
    setSaved(false);
    setEditing(alias);
  }

  function save(form: FormData) {
    if (pending) return;
    setError(undefined);
    startTransition(async () => {
      try {
        const result = await saveLiveScoreTeamAlias(
          editing?.id ?? null,
          editing?.revision ?? 0,
          form,
        );
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setEditing(undefined);
        setSaved(true);
      } catch {
        setError("failed");
      }
    });
  }

  return (
    <div className="grid gap-5" data-localize="off">
      <AdminHeading
        title={copy.title}
        description={copy.description}
        back={{ href: "/admin/fantasy/live-scores", label: copy.provider }}
      >
        <Button
          variant="outline"
          nativeButton={false}
          render={<a href="#team-alias-history" />}
        >
          {copy.history}
        </Button>
        <Button onClick={(event) => open(null, event.currentTarget)}>
          {copy.add}
        </Button>
      </AdminHeading>
      <section className={admin.panel} aria-label={copy.title}>
        <div className="grid items-end gap-3 tablet:grid-cols-2">
          <div className="grid gap-2">
            <label htmlFor={filterId}>{copy.provider}</label>
            <Select
              value={provider}
              onValueChange={(value) => {
                if (value) setProvider(value);
              }}
            >
              <SelectTrigger id={filterId} className="min-h-11 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{copy.all}</SelectItem>
                {liveProviders.map((source) => (
                  <SelectItem key={source} value={source}>
                    {providerNames[source]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <label className="grid gap-2">
            <span>{copy.search}</span>
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="min-h-11"
            />
          </label>
        </div>
        {saved && (
          <p role="status" className={admin.success}>
            {copy.saved}
          </p>
        )}
        {rows.length ? (
          <ul className="mt-3 divide-y divide-border">
            {rows.map((alias) => (
              <li
                key={alias.id}
                className="grid gap-2 py-3 tablet:grid-cols-[1fr_auto] tablet:items-center"
              >
                <div className="min-w-0 break-words">
                  <strong>{alias.name}</strong>
                  <p className={admin.hint}>
                    {providerNames[alias.provider]} ·{" "}
                    {teamLabel(teamsById.get(alias.team), language)}
                  </p>
                  <AliasCodes entry={alias} language={language} />
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="min-h-11 w-fit"
                  aria-label={`${copy.edit} · ${alias.name}`}
                  onClick={(event) => open(alias, event.currentTarget)}
                >
                  {copy.edit}
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className={admin.empty}>{copy.empty}</p>
        )}
      </section>
      <section
        className={admin.panel}
        id="team-alias-history"
        aria-label={copy.history}
      >
        <h2>{copy.history}</h2>
        {history.length ? (
          <ol className={admin.auditList}>
            {history.map((entry) => (
              <li key={entry.id}>
                <details className={admin.detail}>
                  <summary>
                    {providerNames[entry.after.provider]} · {entry.after.name} ·{" "}
                    <time dateTime={entry.at}>
                      {new Intl.DateTimeFormat(
                        language === "th" ? "th-TH" : "en-GB",
                        {
                          dateStyle: "medium",
                          timeStyle: "short",
                          timeZone: "Asia/Bangkok",
                        },
                      ).format(new Date(entry.at))}
                    </time>
                  </summary>
                  <p className={admin.hint}>
                    {copy.actor} · {entry.actor}
                  </p>
                  <dl className="mt-3 grid gap-3 tablet:grid-cols-2">
                    <div>
                      <dt>{copy.before}</dt>
                      <dd>
                        <Snapshot value={entry.before} language={language} />
                      </dd>
                    </div>
                    <div>
                      <dt>{copy.after}</dt>
                      <dd>
                        <Snapshot value={entry.after} language={language} />
                      </dd>
                    </div>
                  </dl>
                </details>
              </li>
            ))}
          </ol>
        ) : (
          <p className={admin.hint}>{copy.noHistory}</p>
        )}
      </section>
      <Dialog
        open={editing !== undefined}
        onOpenChange={(isOpen) => {
          if (!isOpen && !pending) setEditing(undefined);
        }}
      >
        <DialogContent
          mobileLayout="sheet"
          sheetOnTablet
          className="desktop:max-h-[calc(100dvh-2rem)] desktop:max-w-lg desktop:overflow-y-auto"
          closeLabel={language === "th" ? "ปิด" : "Close"}
          finalFocus={opener}
          data-localize="off"
        >
          <DialogHeader className="desktop:pr-8">
            <DialogTitle>{editing ? copy.edit : copy.add}</DialogTitle>
            <DialogDescription>{copy.description}</DialogDescription>
          </DialogHeader>
          {editing !== undefined && (
            <AliasForm
              initial={editing}
              defaultProvider={provider === "all" ? null : provider}
              teams={teams}
              pending={pending}
              error={error}
              language={language}
              onSave={save}
              onCancel={() => setEditing(undefined)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AliasCodes({
  entry,
  language,
}: {
  entry: Pick<Alias, "providerTeamId" | "lookupSlug">;
  language: Language;
}) {
  const copy = aliasCopy[language];
  return (
    <>
      {entry.providerTeamId && (
        <p className={admin.hint}>
          {copy.providerTeamId} · {entry.providerTeamId}
        </p>
      )}
      {entry.lookupSlug && (
        <p className={admin.hint}>
          {copy.lookupSlug} · {entry.lookupSlug}
        </p>
      )}
    </>
  );
}

function Snapshot({
  value,
  language,
}: {
  value: AliasSnapshot | null;
  language: Language;
}) {
  if (!value)
    return <span className={admin.hint}>{aliasCopy[language].created}</span>;
  return (
    <>
      <strong>{value.name}</strong>
      <p className={admin.hint}>
        {providerNames[value.provider]} · {teamLabel(value.teamName, language)}
      </p>
      <AliasCodes entry={value} language={language} />
    </>
  );
}

function AliasForm({
  initial,
  defaultProvider,
  teams,
  pending,
  error,
  language,
  onSave,
  onCancel,
}: {
  initial: Alias | null;
  defaultProvider: LiveProvider | null;
  teams: Team[];
  pending: boolean;
  error: "invalid" | "conflict" | "duplicate" | "failed" | undefined;
  language: Language;
  onSave: (form: FormData) => void;
  onCancel: () => void;
}) {
  const copy = aliasCopy[language];
  const [provider, setProvider] = useState<LiveProvider | null>(
    initial?.provider ?? defaultProvider,
  );
  const [team, setTeam] = useState<string | null>(initial?.team ?? null);
  const [lookupSlug, setLookupSlug] = useState(initial?.lookupSlug ?? "");
  const providerId = useId();
  const teamId = useId();
  const slugHintId = useId();
  const orderedTeams = [...teams].sort((a, b) =>
    teamLabel(a, language).localeCompare(teamLabel(b, language), language),
  );
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(new FormData(event.currentTarget));
      }}
    >
      <input type="hidden" name="provider" value={provider ?? ""} />
      <input type="hidden" name="team" value={team ?? ""} />
      <div className="grid gap-2">
        <label htmlFor={providerId}>{copy.provider}</label>
        <Select value={provider} onValueChange={setProvider} disabled={pending}>
          <SelectTrigger
            id={providerId}
            aria-required="true"
            className="min-h-11 w-full"
          >
            <SelectValue placeholder={copy.selectProvider} />
          </SelectTrigger>
          <SelectContent>
            {liveProviders.map((source) => (
              <SelectItem key={source} value={source}>
                {providerNames[source]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2">
        <label htmlFor={teamId}>{copy.team}</label>
        <Select value={team} onValueChange={setTeam} disabled={pending}>
          <SelectTrigger
            id={teamId}
            aria-required="true"
            className="min-h-11 w-full"
          >
            <SelectValue placeholder={copy.selectTeam} />
          </SelectTrigger>
          <SelectContent>
            {orderedTeams.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {teamLabel(option, language)}
                {option.countryCode
                  ? ` · ${option.countryCode.toUpperCase()}`
                  : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <label className="grid gap-2">
        <span>{copy.providerName}</span>
        <Input
          name="name"
          defaultValue={initial?.name}
          required
          maxLength={160}
          className="min-h-11"
          disabled={pending}
        />
      </label>
      <label className="grid gap-2">
        <span>
          {copy.providerTeamId} ({copy.optional})
        </span>
        <Input
          name="providerTeamId"
          defaultValue={initial?.providerTeamId ?? ""}
          maxLength={80}
          className="min-h-11"
          disabled={pending}
        />
      </label>
      {provider === "sportscore" && (
        <label className="grid gap-2">
          <span>
            {copy.lookupSlug} ({copy.optional})
          </span>
          <Input
            name="lookupSlug"
            value={lookupSlug}
            onChange={(event) => setLookupSlug(event.target.value)}
            aria-describedby={slugHintId}
            maxLength={120}
            className="min-h-11"
            disabled={pending}
          />
          <span id={slugHintId} className={admin.hint}>
            {copy.lookupSlugHint}
          </span>
        </label>
      )}
      {error && (
        <p role="alert" className={admin.error}>
          {copy[error]}
        </p>
      )}
      <div className={`${admin.actions} sticky bottom-0 bg-popover py-2`}>
        <AdminActionButton
          pending={pending}
          pendingLabel={copy.saving}
          disabled={!provider || !team || error === "conflict"}
        >
          {copy.save}
        </AdminActionButton>
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={pending}
        >
          {copy.cancel}
        </Button>
      </div>
    </form>
  );
}
