import "server-only";
import { resolvePlayerTier } from "@/lib/fantasy/rules";

import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { connection } from "next/server";
import { cache } from "react";
import { db } from "@/db";
import {
  fantasyAdminAuditLog,
  fantasyGameweeks,
  fantasyPlayerMatchStats,
  fantasyPlayers,
  fantasyPlayerTiers,
  fantasySeasons,
  fantasyTierChangeEvents,
} from "@/db/schema";
import { requireAdmin } from "@/lib/auth/context";
import { FANTASY_SEASON_SLUG } from "@/lib/fantasy/season";
import { fixtureAwaitsMatchImport } from "@/lib/fantasy/fixture-score-state";
import { orderedProviders, providerNames } from "@/lib/live-scores/sources";

export const getAdminContext = cache(async () => {
  await connection();
  await requireAdmin();
  const season = await db.query.fantasySeasons.findFirst({
    where: eq(fantasySeasons.slug, FANTASY_SEASON_SLUG),
  });
  if (!season) throw new Error("Fantasy season was not found.");
  const weeks = await db
    .select()
    .from(fantasyGameweeks)
    .where(eq(fantasyGameweeks.fantasySeasonId, season.id))
    .orderBy(asc(fantasyGameweeks.number));
  const current =
    weeks.find((w) => w.status === "open") ??
    weeks.find((w) => w.status === "planned") ??
    weeks.at(-1);
  // One request-time clock keeps deadline copy consistent within a render.
  return { season, weeks, current, now: new Date() };
});

export type AdminGameweekReadiness = {
  number: number;
  fixtures: number;
  finished: number;
  withStats: number;
  finishedWithoutStats: number;
};

/** Fixture completion and stat coverage used to explain lifecycle readiness. */
export async function getAdminGameweekReadiness(
  numbers: number[],
): Promise<Map<number, AdminGameweekReadiness>> {
  const context = await getAdminContext();
  if (!numbers.length) return new Map();
  const result = await db.execute<AdminGameweekReadiness>(sql`
    select f.matchweek::int as number, count(*)::int fixtures,
      count(*) filter (where f.status = 'finished')::int finished,
      count(*) filter (where stats.count > 0)::int "withStats",
      count(*) filter (where f.status = 'finished' and stats.count = 0)::int "finishedWithoutStats"
    from fixtures f
    left join lateral (
      select count(*)::int count from fantasy_player_match_stats s where s.fixture_id = f.id
    ) stats on true
    where f.competition_season_id = ${context.season.competitionSeasonId}::uuid
      and f.matchweek in (${sql.join(
        numbers.map((n) => sql`${n}`),
        sql`,`,
      )})
    group by f.matchweek`);
  return new Map(result.rows.map((row) => [row.number, row]));
}

export type AdminParams = Record<string, string | string[] | undefined>;
export function param(params: AdminParams, key: string) {
  const value = params[key];
  return typeof value === "string" ? value : "";
}
export function pageNumber(value: string) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? Math.min(n, 100000) : 1;
}

export type AdminTeam = {
  id: string;
  name: string;
  kind: string;
  members: number;
  last_save: string | null;
  recent: boolean;
  points: number | null;
  total_points: number;
  active: boolean;
};

// confirmed_at is written by explicit save/revert actions. Carryover creates a
// revision but does not confirm a selection, so revision timestamps cannot be used.
function participantQuery(seasonId: string, weekId: string | null) {
  return sql`with participants as (
    select t.id, t.name, t.is_active as active,
      case when m.is_bot then 'bot' else m.status::text end as kind,
      (select count(*)::int from fantasy_team_selection_players p where p.selection_id = s.id) as members,
      activity.last_save::text,
      coalesce(activity.last_save >= now() - interval '7 days', false) and not m.is_bot and m.status <> 'abandoned' as recent,
      score.total_points as points,
      coalesce((select sum(gs.total_points)::int from fantasy_team_selections ts join fantasy_team_gameweek_scores gs on gs.selection_id = ts.id where ts.fantasy_team_id = t.id), 0)::int as total_points
    from fantasy_teams t join fantasy_managers m on m.id = t.manager_id
    left join fantasy_team_selections s on s.fantasy_team_id = t.id and s.fantasy_gameweek_id = ${weekId}::uuid
    left join fantasy_team_gameweek_scores score on score.selection_id = s.id
    left join lateral (select max(confirmed_at) as last_save from fantasy_team_selections where fantasy_team_id = t.id) activity on true
    where t.fantasy_season_id = ${seasonId}::uuid
  )`;
}

export async function getAdminParticipants(
  params: AdminParams,
  summaryOnly = false,
) {
  const context = await getAdminContext();
  const week =
    context.weeks.find((w) => String(w.number) === param(params, "gw")) ??
    context.current;
  const cte = participantQuery(context.season.id, week?.id ?? null);
  const kind = param(params, "kind"),
    state = param(params, "state"),
    query = param(params, "q").trim().slice(0, 100);
  const sort = ["name", "points", "recent"].includes(param(params, "sort"))
    ? param(params, "sort")
    : "kind";
  const orderBy =
    sort === "name"
      ? sql`order by name, id`
      : sort === "points"
        ? sql`order by total_points desc, name, id`
        : sort === "recent"
          ? sql`order by last_save desc nulls last, name, id`
          : sql`order by case kind when 'member' then 0 when 'guest' then 1 when 'bot' then 2 else 3 end, name, id`;
  const filters = sql`where (${query} = '' or position(lower(${query}) in lower(name)) > 0)
    and (${kind} not in ('member', 'guest', 'bot', 'abandoned') or kind = ${kind})
    and (${state} <> 'recent' or recent)
    and (${state} <> 'complete' or (members = 15 and active))
    and (${state} <> 'incomplete' or members <> 15 or not active)`;
  const totals = await db.execute<{
    total: number;
    member: number;
    guest: number;
    bot: number;
    abandoned: number;
    recent: number;
    complete: number;
    incomplete: number;
  }>(sql`${cte} select count(*)::int total,
    count(*) filter(where kind = 'member')::int member, count(*) filter(where kind = 'guest')::int guest,
    count(*) filter(where kind = 'bot')::int bot, count(*) filter(where kind = 'abandoned')::int abandoned,
    count(*) filter(where recent)::int recent, count(*) filter(where members = 15 and active)::int complete,
    count(*) filter(where members <> 15 or not active)::int incomplete from participants`);
  if (summaryOnly)
    return {
      ...context,
      week,
      totals: totals.rows[0],
      rows: [] as AdminTeam[],
      total: totals.rows[0].total,
      page: 1,
      query,
      kind,
      state,
      sort,
    };
  const count = await db.execute<{ count: number }>(
    sql`${cte} select count(*)::int count from participants ${filters}`,
  );
  const total = count.rows[0].count;
  const page = Math.min(
    pageNumber(param(params, "page")),
    Math.max(1, Math.ceil(total / 30)),
  );
  const rows = await db.execute<AdminTeam>(
    sql`${cte} select * from participants ${filters} ${orderBy} limit 30 offset ${(page - 1) * 30}`,
  );
  return {
    ...context,
    week,
    totals: totals.rows[0],
    rows: rows.rows,
    total,
    page,
    query,
    kind,
    state,
    sort,
  };
}

export async function getAdminTeam(id: string, gw: string) {
  const context = await getAdminContext();
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  )
    return null;
  const week =
    context.weeks.find((w) => String(w.number) === gw) ?? context.current;
  const result = await db.execute<AdminTeam>(
    sql`${participantQuery(context.season.id, week?.id ?? null)} select * from participants where id = ${id}::uuid`,
  );
  if (!result.rows[0]) return null;
  const squad = await db.execute<{
    id: string;
    th: string;
    en: string;
    position: string;
    tier: number;
    role: string;
    captain: string;
    bench: number | null;
  }>(sql`
    select fp.id, coalesce(p.full_name_th, p.full_name_en) th, p.full_name_en en,
      sp.position_snapshot position, sp.tier_snapshot tier, sp.lineup_role role, sp.captain_role captain, sp.bench_order bench
    from fantasy_team_selections s join fantasy_team_selection_players sp on sp.selection_id = s.id
    join fantasy_players fp on fp.id = sp.fantasy_player_id join players p on p.id = fp.player_id
    where s.fantasy_team_id = ${id}::uuid and s.fantasy_gameweek_id = ${week?.id ?? null}::uuid
    order by sp.lineup_role desc, sp.bench_order nulls first, p.full_name_en`);
  return {
    ...context,
    week,
    team: result.rows[0],
    squad: squad.rows.map((member) => ({
      ...member,
      tier: resolvePlayerTier(
        member.tier,
        week?.tierRulesVersion ?? "two-tier-v1",
      ),
    })),
  };
}

export async function getAdminPlayerState(playerId: string, weekId: string) {
  const context = await getAdminContext();
  const week = context.weeks.find((w) => w.id === weekId);
  if (!week) return null;
  const player = await db.query.fantasyPlayers.findFirst({
    where: and(
      eq(fantasyPlayers.id, playerId),
      eq(fantasyPlayers.fantasySeasonId, context.season.id),
    ),
  });
  if (!player) return null;
  const tiers = await db
    .select({
      level: fantasyPlayerTiers.level,
      number: fantasyGameweeks.number,
    })
    .from(fantasyPlayerTiers)
    .innerJoin(
      fantasyGameweeks,
      eq(fantasyGameweeks.id, fantasyPlayerTiers.effectiveGameweekId),
    )
    .where(eq(fantasyPlayerTiers.fantasyPlayerId, playerId))
    .orderBy(desc(fantasyGameweeks.number));
  const pendingEvents = await db
    .select()
    .from(fantasyTierChangeEvents)
    .where(
      and(
        eq(fantasyTierChangeEvents.effectiveGameweekId, week.id),
        isNull(fantasyTierChangeEvents.appliedAt),
      ),
    )
    .orderBy(
      desc(fantasyTierChangeEvents.createdAt),
      desc(fantasyTierChangeEvents.id),
    );
  const pendingTier = pendingEvents
    .flatMap((event) => event.changes)
    .find((change) => change.fantasyPlayerId === playerId)?.level;
  return {
    isThai: player.isThai,
    pendingTier: pendingTier ?? null,
    tier:
      pendingTier ??
      resolvePlayerTier(
        tiers.find((t) => t.number <= week.number)?.level,
        week.tierRulesVersion,
      ),
  };
}

export async function getAdminMatchStats(fixtureId: string, playerId: string) {
  await getAdminContext();
  const row = await db.query.fantasyPlayerMatchStats.findFirst({
    where: and(
      eq(fantasyPlayerMatchStats.fixtureId, fixtureId),
      eq(fantasyPlayerMatchStats.fantasyPlayerId, playerId),
    ),
  });
  if (!row) return null;
  return {
    minutes: row.minutes,
    goals: row.goals,
    sourceAssists: row.sourceAssists,
    fantasyAssists: row.fantasyAssists,
    goalsConcededWhilePlaying: row.goalsConcededWhilePlaying,
    saves: row.saves,
    penaltySaves: row.penaltySaves,
    penaltyMisses: row.penaltyMisses,
    yellowCards: row.yellowCards,
    redCards: row.redCards,
    ownGoals: row.ownGoals,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getAdminMatchOptions(params: AdminParams) {
  const context = await getAdminContext();
  const gw =
    Number(param(params, "gw")) ||
    context.current?.number ||
    context.weeks[0]?.number;
  const fixtures = await db.execute<{
    id: string;
    matchweek: number;
    home_th: string;
    home_en: string;
    away_th: string;
    away_en: string;
    status: string;
    kickoff_at: string | null;
    home_score: number | null;
    away_score: number | null;
    home_penalty_score: number | null;
    away_penalty_score: number | null;
    highlight_url: string | null;
    stat_rows: number;
    awaiting_match_import: boolean;
  }>(sql`
    select f.id, f.matchweek, home.display_name_th home_th, home.display_name_en home_en,
      away.display_name_th away_th, away.display_name_en away_en, f.status::text,
      f.kickoff_at::text kickoff_at, f.home_score, f.away_score, f.highlight_url,
      f.home_penalty_score, f.away_penalty_score,
      ${fixtureAwaitsMatchImport(sql`f.id`)} awaiting_match_import,
      (select count(*)::int from fantasy_player_match_stats s where s.fixture_id = f.id) stat_rows
    from fixtures f join competition_entries home on home.id=f.home_entry_id join competition_entries away on away.id=f.away_entry_id
    where f.matchweek=${gw} and f.competition_season_id=${context.season.competitionSeasonId}::uuid order by f.kickoff_at nulls last, f.id`);
  const fixture =
    fixtures.rows.find((f) => f.id === param(params, "fixture")) ??
    fixtures.rows[0];
  const players = fixture
    ? await db.execute<{
        id: string;
        th: string;
        en: string;
        club_th: string;
        club_en: string;
        position: string;
        side: "home" | "away";
        minutes: number | null;
        goals: number | null;
        assists: number | null;
        cards: number | null;
        points: number | null;
        has_stats: boolean;
      }>(sql`
    select roster.*, s.minutes, s.goals, coalesce(s.fantasy_assists, s.source_assists) assists,
      (s.yellow_cards + s.red_cards) cards, mp.total_points points, s.id is not null has_stats
    from (
      select distinct on (fp.id) fp.id, coalesce(p.full_name_th,p.full_name_en) th, p.full_name_en en,
        e.display_name_th club_th, e.display_name_en club_en, fp.locked_position::text position,
        case when r.competition_entry_id = f.home_entry_id then 'home' else 'away' end side
      from fixtures f join player_registrations r on r.competition_entry_id in (f.home_entry_id,f.away_entry_id)
      join fantasy_players fp on fp.player_id=r.player_id and fp.fantasy_season_id=${context.season.id}::uuid
      join players p on p.id=fp.player_id join competition_entries e on e.id=r.competition_entry_id
      where f.id=${fixture.id}::uuid order by fp.id, (r.status = 'active') desc, r.registered_from desc, e.id
    ) roster
    left join fantasy_player_match_stats s on s.fixture_id = ${fixture.id}::uuid and s.fantasy_player_id = roster.id
    left join fantasy_player_match_points mp on mp.player_match_stats_id = s.id`)
    : { rows: [] };
  const positionOrder = ["goalkeeper", "defender", "midfielder", "forward"];
  players.rows.sort(
    (a, b) =>
      Number(b.side === "home") - Number(a.side === "home") ||
      Number((b.minutes ?? 0) > 0) - Number((a.minutes ?? 0) > 0) ||
      positionOrder.indexOf(a.position) - positionOrder.indexOf(b.position) ||
      a.th.localeCompare(b.th, "th"),
  );
  const player = players.rows.find((p) => p.id === param(params, "player"));
  const stats =
    fixture && player ? await getAdminMatchStats(fixture.id, player.id) : null;
  return {
    ...context,
    gw,
    fixtures: fixtures.rows,
    fixture,
    players: players.rows,
    player,
    stats,
  };
}

export async function getAdminPlayerOptions(params: AdminParams) {
  const context = await getAdminContext();
  const query = param(params, "q").trim().slice(0, 100);
  const club = param(params, "club");
  const position = param(params, "position"),
    level = param(params, "level");
  const week =
    context.weeks.find((w) => w.id === param(params, "week")) ??
    context.current;
  const rows = await db.execute<{
    id: string;
    th: string;
    en: string;
    club_id: string;
    club_th: string;
    club_en: string;
    position: string;
    is_thai: boolean;
    level: number | null;
  }>(sql`
    select distinct fp.id, coalesce(p.full_name_th,p.full_name_en) th, p.full_name_en en, e.club_id,
      e.display_name_th club_th,e.display_name_en club_en,fp.locked_position::text position,fp.is_thai,
      latest_tier.level
    from fantasy_players fp join players p on p.id=fp.player_id join player_registrations r on r.player_id=p.id
    join competition_entries e on e.id=r.competition_entry_id and e.competition_season_id=${context.season.competitionSeasonId}::uuid
    left join lateral (
      select tier.level from fantasy_player_tiers tier
      join fantasy_gameweeks gw on gw.id=tier.effective_gameweek_id
      where tier.fantasy_player_id=fp.id and gw.number<=${week?.number ?? 1}
      order by gw.number desc limit 1
    ) latest_tier on true
    where fp.fantasy_season_id=${context.season.id}::uuid and fp.is_available and r.status='active' and e.is_active and (${query}='' or position(lower(${query}) in lower(coalesce(p.full_name_th,'')||' '||p.full_name_en))>0)
      and (${club}='' or e.club_id::text=${club})
      and (${position}='' or fp.locked_position::text=${position})
      and (${level}='' or (
        case when ${week?.tierRulesVersion ?? "two-tier-v1"}='two-tier-v1'
          then case when latest_tier.level in (3,4) then 2 else coalesce(latest_tier.level,2) end
          else coalesce(latest_tier.level,4)
        end)::text=${level})
    order by coalesce(p.full_name_th,p.full_name_en),fp.id`);
  const clubs = await db.execute<{ id: string; th: string; en: string }>(
    sql`select club_id id,display_name_th th,display_name_en en from competition_entries where competition_season_id=${context.season.competitionSeasonId}::uuid and is_active order by display_name_th`,
  );
  const unique = Array.from(
    new Map(
      rows.rows.map((p) => [
        p.id,
        {
          ...p,
          level: resolvePlayerTier(
            p.level ?? undefined,
            week?.tierRulesVersion ?? "two-tier-v1",
          ),
        },
      ]),
    ).values(),
  );
  const pageSize = 25;
  const total = unique.length;
  const page = Math.min(
    pageNumber(param(params, "page")),
    Math.max(1, Math.ceil(total / pageSize)),
  );
  const player = unique.find((p) => p.id === param(params, "player"));
  const state =
    player && week ? await getAdminPlayerState(player.id, week.id) : null;
  return {
    ...context,
    rows: unique.slice((page - 1) * pageSize, page * pageSize),
    total,
    page,
    pageSize,
    clubs: clubs.rows,
    player,
    week,
    state,
    query,
    club,
    position,
    level,
  };
}

const auditFieldAliases: Record<string, string> = {
  through_matchweek: "throughMatchweek",
  kickoff_at: "kickoffAt",
  deadline_at: "deadlineAt",
  home_score: "homeScore",
  away_score: "awayScore",
  home_penalty_score: "homePenaltyScore",
  away_penalty_score: "awayPenaltyScore",
  full_name_th: "fullNameTh",
  full_name_en: "fullNameEn",
  name_th: "nameTh",
  name_en: "nameEn",
  short_name_th: "shortNameTh",
  short_name_en: "shortNameEn",
  country_code: "countryCode",
  home_external_team_id: "homeExternalTeamId",
  away_external_team_id: "awayExternalTeamId",
  goals_conceded_while_playing: "goalsConcededWhilePlaying",
  source_assists: "sourceAssists",
  fantasy_assists: "fantasyAssists",
  penalty_saves: "penaltySaves",
  penalty_misses: "penaltyMisses",
  yellow_cards: "yellowCards",
  red_cards: "redCards",
  own_goals: "ownGoals",
  is_thai: "isThai",
  average_points: "averagePoints",
  highest_points: "highestPoints",
};

// Do not send source payloads, bot provisioning payloads or other unrelated
// internal properties to the browser. Only known correction fields are shown.
const auditAllowedFields = new Set([
  "throughMatchweek",
  "changedClubs",
  "level",
  "tierSnapshot",
  "tierRulesVersion",
  "tierSlots",
  "gameweek",
  "gameweekId",
  "isThai",
  "effectiveGameweekId",
  "minutes",
  "goals",
  "sourceAssists",
  "fantasyAssists",
  "goalsConcededWhilePlaying",
  "saves",
  "penaltySaves",
  "penaltyMisses",
  "yellowCards",
  "redCards",
  "ownGoals",
  "status",
  "number",
  "nextGameweek",
  "kickoffAt",
  "deadlineAt",
  "homeScore",
  "awayScore",
  "homePenaltyScore",
  "awayPenaltyScore",
  "highlightUrl",
  "matchweek",
  "fullNameTh",
  "fullNameEn",
  "shortNameTh",
  "averagePoints",
  "highestPoints",
]);

const calendarAuditFields = new Set([
  "matchDate",
  "kickoffTime",
  "competition",
  "competitionEn",
  "round",
  "roundEn",
  "venue",
  "venueEn",
  "homeName",
  "homeNameEn",
  "homeKind",
  "homeCountryCode",
  "homeClubId",
  "homeExternalTeamId",
  "awayName",
  "awayNameEn",
  "awayKind",
  "awayCountryCode",
  "awayClubId",
  "awayExternalTeamId",
  "homePenalties",
  "awayPenalties",
  "sourceUrl",
  "highlightUrl",
  "sourceKey",
]);

const externalTeamAuditFields = new Set([
  "nameTh",
  "nameEn",
  "shortNameTh",
  "shortNameEn",
  "kind",
  "countryCode",
]);

function auditValue(value: unknown) {
  if (value === null || value === undefined) return null;
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/**
 * Normalise snake_case database snapshots and camelCase service payloads into
 * one allowlisted shape, then keep the fields whose value actually changed.
 * When only one side was recorded, every recorded field is shown.
 */
function auditChanges(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
  entityType: string,
  action: string,
) {
  const pick = (value: Record<string, unknown> | null) => {
    const picked: Record<string, string | null> = {};
    if (!value) return picked;
    if (
      entityType === "live_score_settings" &&
      action === "update_live_score_settings"
    ) {
      for (const key of ["enabled", "rightsConfirmedFor"]) {
        const list = value[key];
        if (Array.isArray(list)) {
          const names = orderedProviders(list).map(
            (provider) => providerNames[provider],
          );
          if (key === "enabled" || names.length) picked[key] = names.join(", ");
        }
      }
      if (typeof value.revision === "number")
        picked.revision = String(value.revision);
      return picked;
    }
    if (
      entityType === "live_score_team_alias" &&
      action === "save_live_score_team_alias"
    ) {
      const { provider, name, providerTeamId, lookupSlug, team, revision } =
        value;
      const source =
        typeof provider === "string" && orderedProviders([provider])[0];
      if (source) picked.provider = providerNames[source];
      if (typeof name === "string") picked.providerName = name;
      if (typeof providerTeamId === "string")
        picked.providerTeamId = providerTeamId;
      if (typeof lookupSlug === "string") picked.lookupSlug = lookupSlug;
      if (typeof revision === "number") picked.revision = String(revision);
      if (team && typeof team === "object") {
        if ("th" in team && typeof team.th === "string")
          picked.nameTh = team.th;
        if ("en" in team && typeof team.en === "string")
          picked.nameEn = team.en;
      }
      return picked;
    }
    for (const [key, raw] of Object.entries(value)) {
      const name = auditFieldAliases[key] ?? key;
      if (
        auditAllowedFields.has(name) ||
        (entityType === "thai_football_match" &&
          calendarAuditFields.has(name)) ||
        (entityType === "thai_football_external_team" &&
          externalTeamAuditFields.has(name)) ||
        (action === "correct_fixture_schedule" &&
          entityType === "fixture" &&
          name === "sourceUrl")
      )
        picked[name] = auditValue(raw);
    }
    return picked;
  };
  const left = pick(before);
  const right = pick(after);
  const keys = Array.from(
    new Set([...Object.keys(left), ...Object.keys(right)]),
  );
  const compare = before && after;
  return keys
    .filter((key) => !compare || (left[key] ?? null) !== (right[key] ?? null))
    .map((key) => ({
      key,
      before: left[key] ?? null,
      after: right[key] ?? null,
    }));
}

export async function getAdminAudit(params: AdminParams) {
  await getAdminContext();
  const action = param(params, "action");
  const where = action ? eq(fantasyAdminAuditLog.action, action) : undefined;
  const [count] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(fantasyAdminAuditLog)
    .where(where);
  const page = Math.min(
    pageNumber(param(params, "page")),
    Math.max(1, Math.ceil(count.count / 30)),
  );
  const rows = await db
    .select()
    .from(fantasyAdminAuditLog)
    .where(where)
    .orderBy(
      desc(fantasyAdminAuditLog.createdAt),
      desc(fantasyAdminAuditLog.id),
    )
    .limit(30)
    .offset((page - 1) * 30);
  const actions = await db
    .selectDistinct({ action: fantasyAdminAuditLog.action })
    .from(fantasyAdminAuditLog)
    .orderBy(asc(fantasyAdminAuditLog.action));
  const names = rows.length
    ? await db.execute<{
        id: string;
        th: string | null;
        en: string | null;
      }>(sql`
    select a.id,
      coalesce(p.full_name_th, p.full_name_en, direct.full_name_th, direct.full_name_en, t.name,
        'GW ' || g.number::text, fh.display_name_th || ' พบ ' || fa.display_name_th) th,
      coalesce(p.full_name_en, direct.full_name_en, t.name,
        'GW ' || g.number::text, fh.display_name_en || ' vs ' || fa.display_name_en) en
    from fantasy_admin_audit_log a
    left join fantasy_player_match_stats s on a.entity_type='fantasy_player_match_stats' and s.id=a.entity_id
    left join fantasy_players fp on fp.id=case when a.entity_type='fantasy_player' then a.entity_id else s.fantasy_player_id end
    left join players p on p.id=fp.player_id
    left join players direct on a.entity_type='player' and direct.id=a.entity_id
    left join fantasy_teams t on a.entity_type='fantasy_team' and t.id=a.entity_id
    left join fantasy_gameweeks g on a.entity_type='fantasy_gameweek' and g.id=a.entity_id
    left join fixtures f on a.entity_type='fixture' and f.id=a.entity_id
    left join competition_entries fh on fh.id=f.home_entry_id
    left join competition_entries fa on fa.id=f.away_entry_id
    where a.id in (${sql.join(
      rows.map((r) => sql`${r.id}::uuid`),
      sql`,`,
    )})`)
    : { rows: [] };
  const byId = new Map(names.rows.map((n) => [n.id, n]));
  return {
    rows: rows.map((row) => {
      const name = byId.get(row.id);
      return {
        id: row.id,
        action: row.action,
        entityType: row.entityType,
        entityId: row.entityId,
        reason: row.reason,
        changedBy: row.changedBy,
        createdAt: row.createdAt,
        name:
          name?.th || name?.en
            ? { th: name.th ?? name.en ?? "", en: name.en ?? name.th ?? "" }
            : null,
        changes: auditChanges(
          row.before,
          row.after,
          row.entityType,
          row.action,
        ),
      };
    }),
    actions: actions.map((row) => row.action),
    total: count.count,
    page,
    action,
  };
}
