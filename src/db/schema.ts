import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import type { StandingZone } from "../lib/fantasy/competition-standings";
import type { StandingsSnapshot } from "../lib/standings-snapshot";
import type { NewsSource, NewsVideo } from "../lib/news";

export const competitionTypeEnum = pgEnum("competition_type", [
  "league",
  "cup",
]);

export const competitionSeasonStatusEnum = pgEnum("competition_season_status", [
  "planned",
  "active",
  "completed",
  "cancelled",
]);

export const playerPositionEnum = pgEnum("player_position", [
  "goalkeeper",
  "defender",
  "midfielder",
  "forward",
  "unknown",
]);

export const playerRegistrationStatusEnum = pgEnum(
  "player_registration_status",
  ["active", "inactive"],
);

export const fixtureStatusEnum = pgEnum("fixture_status", [
  "scheduled",
  "time_tbc",
  "live",
  "finished",
  "postponed",
  "cancelled",
]);

export const fantasyGameweekStatusEnum = pgEnum("fantasy_gameweek_status", [
  "planned",
  "open",
  "locked",
  "provisional",
  "final",
]);

export const fantasySelectionStatusEnum = pgEnum("fantasy_selection_status", [
  "draft",
  "locked",
]);

export const fantasyChipEnum = pgEnum("fantasy_chip", [
  "triple_captain",
  "bench_boost",
  "wildcard",
]);

export const fantasyLineupRoleEnum = pgEnum("fantasy_lineup_role", [
  "starter",
  "bench",
]);

export const fantasyCaptainRoleEnum = pgEnum("fantasy_captain_role", [
  "none",
  "captain",
  "vice_captain",
]);

export const fantasyRevisionStatusEnum = pgEnum("fantasy_revision_status", [
  "confirmed",
  "cancelled",
]);

export const fantasyStatsStatusEnum = pgEnum("fantasy_stats_status", [
  "imported",
  "reviewed",
  "corrected",
]);

export const fantasyScoreStatusEnum = pgEnum("fantasy_score_status", [
  "provisional",
  "final",
]);

export const fantasyLeagueTypeEnum = pgEnum("fantasy_league_type", [
  "overall",
  "private",
]);

export const fantasyManagerStatusEnum = pgEnum("fantasy_manager_status", [
  "seeded",
  "guest",
  "member",
  "abandoned",
  "bot",
]);

export const fantasyRankingStatusEnum = pgEnum("fantasy_ranking_status", [
  "draft",
  "published",
  "superseded",
]);

export const fantasyRankingConfidenceEnum = pgEnum(
  "fantasy_ranking_confidence",
  ["low", "medium", "high"],
);

export const authEmailProviderEnum = pgEnum("auth_email_provider", [
  "resend",
  "brevo",
  "mailjet",
]);

export const authEmailDeliveryStatusEnum = pgEnum(
  "auth_email_delivery_status",
  ["accepted", "failed", "skipped_quota"],
);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
};

export const authUsers = pgTable(
  "auth_users",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    emailVerified: boolean("email_verified").default(false).notNull(),
    image: text("image"),
    isAnonymous: boolean("is_anonymous").default(false),
    role: varchar("role", { length: 16 }).default("member").notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("auth_users_email_unique").on(table.email),
    index("auth_users_anonymous_idx").on(table.isAnonymous),
    check("auth_users_role_check", sql`${table.role} in ('member', 'admin')`),
  ],
);

export const authSessions = pgTable(
  "auth_sessions",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("auth_sessions_token_unique").on(table.token),
    index("auth_sessions_user_idx").on(table.userId),
    index("auth_sessions_expires_idx").on(table.expiresAt),
  ],
);

export const authAccounts = pgTable(
  "auth_accounts",
  {
    id: text("id").primaryKey(),
    issuer: text("issuer"),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text("scope"),
    password: text("password"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("auth_accounts_issuer_account_unique").on(
      table.issuer,
      table.accountId,
    ),
    uniqueIndex("auth_accounts_provider_account_unique").on(
      table.providerId,
      table.accountId,
    ),
    index("auth_accounts_user_idx").on(table.userId),
  ],
);

export const authVerifications = pgTable(
  "auth_verifications",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ...timestamps,
  },
  (table) => [
    index("auth_verifications_identifier_idx").on(table.identifier),
    index("auth_verifications_expires_idx").on(table.expiresAt),
  ],
);

export const authRateLimits = pgTable(
  "auth_rate_limits",
  {
    id: text("id").primaryKey(),
    key: text("key").notNull(),
    count: integer("count").notNull(),
    lastRequest: bigint("last_request", { mode: "number" }).notNull(),
  },
  (table) => [uniqueIndex("auth_rate_limits_key_unique").on(table.key)],
);

export const authEmailDeliveries = pgTable(
  "auth_email_deliveries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    provider: authEmailProviderEnum("provider").notNull(),
    status: authEmailDeliveryStatusEnum("status").notNull(),
    recipientHash: varchar("recipient_hash", { length: 64 }).notNull(),
    purpose: varchar("purpose", { length: 32 }).default("sign-in").notNull(),
    providerMessageId: text("provider_message_id"),
    errorCode: text("error_code"),
    ...timestamps,
  },
  (table) => [
    index("auth_email_deliveries_provider_created_idx").on(
      table.provider,
      table.createdAt,
    ),
    index("auth_email_deliveries_recipient_created_idx").on(
      table.recipientHash,
      table.createdAt,
    ),
  ],
);

export const competitions = pgTable(
  "competitions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: varchar("code", { length: 32 }).notNull(),
    nameTh: text("name_th").notNull(),
    nameEn: text("name_en").notNull(),
    type: competitionTypeEnum("type").default("league").notNull(),
    countryCode: varchar("country_code", { length: 2 }).default("TH").notNull(),
    level: smallint("level"),
    logoUrl: text("logo_url"),
    sourceName: text("source_name").notNull(),
    sourceUrl: text("source_url").notNull(),
    externalId: text("external_id").notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("competitions_code_unique").on(table.code),
    uniqueIndex("competitions_source_external_unique").on(
      table.sourceName,
      table.externalId,
    ),
  ],
);

export const seasons = pgTable(
  "seasons",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 16 }).notNull(),
    startsOn: date("starts_on", { mode: "string" }).notNull(),
    endsOn: date("ends_on", { mode: "string" }).notNull(),
    sourceName: text("source_name").notNull(),
    sourceUrl: text("source_url").notNull(),
    externalId: text("external_id").notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("seasons_name_unique").on(table.name),
    uniqueIndex("seasons_source_external_unique").on(
      table.sourceName,
      table.externalId,
    ),
    check(
      "seasons_date_order_check",
      sql`${table.endsOn} >= ${table.startsOn}`,
    ),
  ],
);

export const competitionSeasons = pgTable(
  "competition_seasons",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    competitionId: uuid("competition_id")
      .notNull()
      .references(() => competitions.id, { onDelete: "cascade" }),
    seasonId: uuid("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "cascade" }),
    nameTh: text("name_th").notNull(),
    nameEn: text("name_en").notNull(),
    status: competitionSeasonStatusEnum("status").default("planned").notNull(),
    startsOn: date("starts_on", { mode: "string" }).notNull(),
    endsOn: date("ends_on", { mode: "string" }).notNull(),
    logoUrl: text("logo_url"),
    continentalPlaces: integer("continental_places").default(0).notNull(),
    relegationPlaces: integer("relegation_places").default(0).notNull(),
    standingsZones: jsonb("standings_zones").$type<StandingZone[]>(),
    sourceName: text("source_name").notNull(),
    sourceUrl: text("source_url").notNull(),
    externalId: text("external_id").notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("competition_seasons_competition_season_unique").on(
      table.competitionId,
      table.seasonId,
    ),
    uniqueIndex("competition_seasons_source_external_unique").on(
      table.sourceName,
      table.externalId,
    ),
    index("competition_seasons_status_idx").on(table.status),
    check(
      "competition_seasons_standings_places_check",
      sql`${table.continentalPlaces} >= 0 AND ${table.relegationPlaces} >= 0`,
    ),
    check(
      "competition_seasons_standings_zones_array_check",
      sql`jsonb_typeof(${table.standingsZones}) = 'array'`,
    ),
    check(
      "competition_seasons_date_order_check",
      sql`${table.endsOn} >= ${table.startsOn}`,
    ),
  ],
);

export const venues = pgTable(
  "venues",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    nameTh: text("name_th").notNull(),
    nameEn: text("name_en"),
    provinceTh: text("province_th"),
    provinceEn: text("province_en"),
    capacity: integer("capacity"),
    address: text("address"),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    photoUrl: text("photo_url"),
    sourceName: text("source_name").notNull(),
    sourceUrl: text("source_url").notNull(),
    externalId: text("external_id").notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("venues_source_external_unique").on(
      table.sourceName,
      table.externalId,
    ),
    index("venues_name_th_idx").on(table.nameTh),
    check(
      "venues_capacity_nonnegative_check",
      sql`${table.capacity} is null or ${table.capacity} >= 0`,
    ),
    check(
      "venues_latitude_range_check",
      sql`${table.latitude} is null or (${table.latitude} >= -90 and ${table.latitude} <= 90)`,
    ),
    check(
      "venues_longitude_range_check",
      sql`${table.longitude} is null or (${table.longitude} >= -180 and ${table.longitude} <= 180)`,
    ),
  ],
);

export const clubs = pgTable(
  "clubs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: varchar("slug", { length: 120 }).notNull(),
    nameTh: text("name_th").notNull(),
    nameEn: text("name_en").notNull(),
    shortNameTh: text("short_name_th"),
    shortNameEn: text("short_name_en"),
    abbreviation: varchar("abbreviation", { length: 24 }),
    logoUrl: text("logo_url"),
    websiteUrl: text("website_url"),
    isActive: boolean("is_active").default(true).notNull(),
    sourceName: text("source_name").notNull(),
    sourceUrl: text("source_url").notNull(),
    externalId: text("external_id").notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("clubs_slug_unique").on(table.slug),
    uniqueIndex("clubs_source_external_unique").on(
      table.sourceName,
      table.externalId,
    ),
    index("clubs_name_th_idx").on(table.nameTh),
    index("clubs_name_en_idx").on(table.nameEn),
  ],
);

export const newsArticles = pgTable(
  "news_articles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: varchar("slug", { length: 120 }).notNull().unique(),
    titleTh: text("title_th").notNull(),
    titleEn: text("title_en").notNull(),
    bodyTh: text("body_th").notNull(),
    bodyEn: text("body_en").notNull(),
    imageUrl: text("image_url"),
    imageAltTh: text("image_alt_th").notNull(),
    imageAltEn: text("image_alt_en").notNull(),
    imageCredit: text("image_credit").notNull(),
    videoUrl: text("video_url"),
    videoSource: text("video_source").$type<NewsVideo["source"]>(),
    videoDurationMs: integer("video_duration_ms"),
    videoFrameCount: integer("video_frame_count"),
    videoSizeBytes: integer("video_size_bytes"),
    videoSmallUrl: text("video_small_url"),
    videoSmallSizeBytes: integer("video_small_size_bytes"),
    sources: jsonb("sources").$type<NewsSource[]>().notNull(),
    includesThailand: boolean("includes_thailand").notNull().default(false),
    teamCategories: text("team_categories")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    revision: integer("revision").notNull().default(1),
    ...timestamps,
  },
  (table) => [
    check(
      "news_articles_team_categories_check",
      sql`${table.teamCategories} <@ ARRAY['thailand-men', 'thailand-women', 'other-teams']::text[]`,
    ),
    index("news_articles_published_idx")
      .on(table.publishedAt.desc(), table.id.desc())
      .where(sql`${table.publishedAt} is not null`),
  ],
);

export const newsArticleClubs = pgTable(
  "news_article_clubs",
  {
    articleId: uuid("article_id")
      .notNull()
      .references(() => newsArticles.id, { onDelete: "cascade" }),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id),
  },
  (table) => [
    uniqueIndex("news_article_clubs_article_club_unique").on(
      table.articleId,
      table.clubId,
    ),
    index("news_article_clubs_club_idx").on(table.clubId, table.articleId),
  ],
);

export const clubVisualIdentities = pgTable(
  "club_visual_identities",
  {
    clubId: uuid("club_id")
      .primaryKey()
      .references(() => clubs.id, { onDelete: "cascade" }),
    topLeftColor: varchar("top_left_color", { length: 7 }).notNull(),
    topRightColor: varchar("top_right_color", { length: 7 }).notNull(),
    bottomLeftColor: varchar("bottom_left_color", { length: 7 }).notNull(),
    bottomRightColor: varchar("bottom_right_color", { length: 7 }).notNull(),
    sourceName: text("source_name").notNull(),
    sourceUrl: text("source_url").notNull(),
    notes: text("notes"),
    ...timestamps,
  },
  (table) => [
    check(
      "club_visual_identities_top_left_hex_check",
      sql`${table.topLeftColor} ~ '^#[0-9A-Fa-f]{6}$'`,
    ),
    check(
      "club_visual_identities_top_right_hex_check",
      sql`${table.topRightColor} ~ '^#[0-9A-Fa-f]{6}$'`,
    ),
    check(
      "club_visual_identities_bottom_left_hex_check",
      sql`${table.bottomLeftColor} ~ '^#[0-9A-Fa-f]{6}$'`,
    ),
    check(
      "club_visual_identities_bottom_right_hex_check",
      sql`${table.bottomRightColor} ~ '^#[0-9A-Fa-f]{6}$'`,
    ),
  ],
);

export const thaiFootballTeamKindEnum = pgEnum("thai_football_team_kind", [
  "club",
  "national",
]);

export const thaiFootballExternalTeams = pgTable(
  "thai_football_external_teams",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    kind: thaiFootballTeamKindEnum("kind").notNull(),
    countryCode: varchar("country_code", { length: 6 }).notNull(),
    nameTh: text("name_th"),
    nameEn: text("name_en"),
    shortNameTh: text("short_name_th").notNull(),
    shortNameEn: text("short_name_en").notNull(),
    revision: integer("revision").notNull().default(1),
    ...timestamps,
  },
  (table) => [
    check(
      "thai_football_external_teams_name_check",
      sql`num_nonnulls(nullif(btrim(${table.nameTh}), ''), nullif(btrim(${table.nameEn}), '')) > 0`,
    ),
    check(
      "thai_football_external_teams_short_names_check",
      sql`${table.shortNameTh} ~ '[^[:space:]]' and ${table.shortNameEn} ~ '[^[:space:]]'`,
    ),
    uniqueIndex("thai_football_external_teams_name_th_unique").on(
      table.kind,
      table.countryCode,
      sql`lower(btrim(${table.nameTh}))`,
    ),
    uniqueIndex("thai_football_external_teams_name_en_unique").on(
      table.kind,
      table.countryCode,
      sql`lower(btrim(${table.nameEn}))`,
    ),
  ],
);

export const thaiFootballMatches = pgTable(
  "thai_football_matches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    matchDate: date("match_date").notNull(),
    kickoffTime: varchar("kickoff_time", { length: 5 }),
    status: fixtureStatusEnum("status").notNull().default("scheduled"),
    competition: text("competition").notNull(),
    competitionEn: text("competition_en"),
    round: text("round"),
    roundEn: text("round_en"),
    venue: text("venue"),
    venueEn: text("venue_en"),
    homeName: text("home_name"),
    homeNameEn: text("home_name_en"),
    homeKind: thaiFootballTeamKindEnum("home_kind").notNull(),
    homeCountryCode: varchar("home_country_code", { length: 6 }).notNull(),
    homeClubId: uuid("home_club_id").references(() => clubs.id),
    homeExternalTeamId: uuid("home_external_team_id").references(
      () => thaiFootballExternalTeams.id,
    ),
    awayName: text("away_name"),
    awayNameEn: text("away_name_en"),
    awayKind: thaiFootballTeamKindEnum("away_kind").notNull(),
    awayCountryCode: varchar("away_country_code", { length: 6 }).notNull(),
    awayClubId: uuid("away_club_id").references(() => clubs.id),
    awayExternalTeamId: uuid("away_external_team_id").references(
      () => thaiFootballExternalTeams.id,
    ),
    homeScore: smallint("home_score"),
    awayScore: smallint("away_score"),
    homePenalties: smallint("home_penalties"),
    awayPenalties: smallint("away_penalties"),
    sourceUrl: text("source_url"),
    highlightUrl: text("highlight_url"),
    sourceKey: text("source_key"),
    revision: integer("revision").notNull().default(1),
    ...timestamps,
  },
  (table) => [
    index("thai_football_matches_date_idx").on(
      table.matchDate,
      table.kickoffTime,
    ),
    uniqueIndex("thai_football_matches_source_key_unique").on(table.sourceKey),
    check(
      "thai_football_matches_external_teams_check",
      sql`num_nonnulls(${table.homeClubId}, ${table.homeExternalTeamId}) <= 1
          and num_nonnulls(${table.awayClubId}, ${table.awayExternalTeamId}) <= 1
          and (${table.homeExternalTeamId} is null or ${table.awayExternalTeamId} is null
            or ${table.homeExternalTeamId} <> ${table.awayExternalTeamId})`,
    ),
    check(
      "thai_football_matches_home_team_check",
      sql`num_nonnulls(${table.homeName}, ${table.homeNameEn}, ${table.homeClubId}) > 0
          and (${table.homeClubId} is null or (${table.homeKind} = 'club' and ${table.homeCountryCode} = 'th'))`,
    ),
    check(
      "thai_football_matches_away_team_check",
      sql`num_nonnulls(${table.awayName}, ${table.awayNameEn}, ${table.awayClubId}) > 0
          and (${table.awayClubId} is null or (${table.awayKind} = 'club' and ${table.awayCountryCode} = 'th'))`,
    ),
    check(
      "thai_football_matches_score_check",
      sql`case when ${table.status} = 'finished' then
            ${table.homeScore} is not null and ${table.awayScore} is not null
            and ${table.homeScore} >= 0 and ${table.awayScore} >= 0
            and (num_nonnulls(${table.homePenalties}, ${table.awayPenalties}) = 0
              or (num_nonnulls(${table.homePenalties}, ${table.awayPenalties}) = 2
                and ${table.homePenalties} >= 0 and ${table.awayPenalties} >= 0
                and ${table.homePenalties} <> ${table.awayPenalties}))
          else num_nonnulls(${table.homeScore}, ${table.awayScore}, ${table.homePenalties}, ${table.awayPenalties}) = 0 end`,
    ),
  ],
);

export const competitionEntries = pgTable(
  "competition_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    competitionSeasonId: uuid("competition_season_id")
      .notNull()
      .references(() => competitionSeasons.id, { onDelete: "cascade" }),
    clubId: uuid("club_id")
      .notNull()
      .references(() => clubs.id, { onDelete: "restrict" }),
    homeVenueId: uuid("home_venue_id").references(() => venues.id, {
      onDelete: "set null",
    }),
    displayNameTh: text("display_name_th").notNull(),
    displayNameEn: text("display_name_en").notNull(),
    abbreviation: varchar("abbreviation", { length: 24 }),
    logoUrl: text("logo_url"),
    isActive: boolean("is_active").default(true).notNull(),
    sourceName: text("source_name").notNull(),
    sourceUrl: text("source_url").notNull(),
    externalId: text("external_id").notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("competition_entries_season_club_unique").on(
      table.competitionSeasonId,
      table.clubId,
    ),
    uniqueIndex("competition_entries_source_external_unique").on(
      table.sourceName,
      table.externalId,
    ),
    index("competition_entries_competition_season_idx").on(
      table.competitionSeasonId,
    ),
  ],
);

export const players = pgTable(
  "players",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fullNameTh: text("full_name_th"),
    fullNameEn: text("full_name_en").notNull(),
    shortNameTh: text("short_name_th"),
    shortNameEn: text("short_name_en"),
    knownAs: text("known_as"),
    birthDate: date("birth_date", { mode: "string" }),
    nationality: text("nationality"),
    primaryPosition: playerPositionEnum("primary_position")
      .default("unknown")
      .notNull(),
    positionDetail: text("position_detail"),
    isActive: boolean("is_active").default(true).notNull(),
    sourceName: text("source_name").notNull(),
    sourceUrl: text("source_url").notNull(),
    externalId: text("external_id").notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("players_source_external_unique").on(
      table.sourceName,
      table.externalId,
    ),
    index("players_full_name_en_idx").on(table.fullNameEn),
    index("players_primary_position_idx").on(table.primaryPosition),
  ],
);

export const playerRegistrations = pgTable(
  "player_registrations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    competitionEntryId: uuid("competition_entry_id")
      .notNull()
      .references(() => competitionEntries.id, { onDelete: "cascade" }),
    playerId: uuid("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    registeredPosition: playerPositionEnum("registered_position")
      .default("unknown")
      .notNull(),
    registeredFrom: date("registered_from", { mode: "string" }).notNull(),
    registeredUntil: date("registered_until", { mode: "string" }),
    status: playerRegistrationStatusEnum("status").default("active").notNull(),
    sourceName: text("source_name").notNull(),
    sourceUrl: text("source_url").notNull(),
    externalId: text("external_id").notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("player_registrations_source_external_unique").on(
      table.sourceName,
      table.externalId,
    ),
    uniqueIndex("player_registrations_entry_player_from_unique").on(
      table.competitionEntryId,
      table.playerId,
      table.registeredFrom,
    ),
    index("player_registrations_entry_status_idx").on(
      table.competitionEntryId,
      table.status,
    ),
    index("player_registrations_player_idx").on(table.playerId),
    check(
      "player_registrations_date_order_check",
      sql`${table.registeredUntil} is null or ${table.registeredUntil} >= ${table.registeredFrom}`,
    ),
  ],
);

export const fixtures = pgTable(
  "fixtures",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    competitionSeasonId: uuid("competition_season_id")
      .notNull()
      .references(() => competitionSeasons.id, { onDelete: "cascade" }),
    homeEntryId: uuid("home_entry_id")
      .notNull()
      .references(() => competitionEntries.id, { onDelete: "restrict" }),
    awayEntryId: uuid("away_entry_id")
      .notNull()
      .references(() => competitionEntries.id, { onDelete: "restrict" }),
    venueId: uuid("venue_id").references(() => venues.id, {
      onDelete: "set null",
    }),
    matchNumber: integer("match_number"),
    matchweek: smallint("matchweek").notNull(),
    kickoffAt: timestamp("kickoff_at", { withTimezone: true }),
    status: fixtureStatusEnum("status").default("scheduled").notNull(),
    homeScore: smallint("home_score"),
    awayScore: smallint("away_score"),
    homePenaltyScore: smallint("home_penalty_score"),
    awayPenaltyScore: smallint("away_penalty_score"),
    highlightUrl: text("highlight_url"),
    sourceName: text("source_name").notNull(),
    sourceUrl: text("source_url").notNull(),
    externalId: text("external_id").notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("fixtures_source_external_unique").on(
      table.sourceName,
      table.externalId,
    ),
    uniqueIndex("fixtures_season_teams_unique").on(
      table.competitionSeasonId,
      table.homeEntryId,
      table.awayEntryId,
    ),
    index("fixtures_season_kickoff_idx").on(
      table.competitionSeasonId,
      table.kickoffAt,
    ),
    index("fixtures_season_matchweek_idx").on(
      table.competitionSeasonId,
      table.matchweek,
    ),
    index("fixtures_home_entry_idx").on(table.homeEntryId),
    index("fixtures_away_entry_idx").on(table.awayEntryId),
    index("fixtures_status_idx").on(table.status),
    check(
      "fixtures_distinct_teams_check",
      sql`${table.homeEntryId} <> ${table.awayEntryId}`,
    ),
    check(
      "fixtures_scores_nonnegative_check",
      sql`(${table.homeScore} is null or ${table.homeScore} >= 0) and (${table.awayScore} is null or ${table.awayScore} >= 0) and (${table.homePenaltyScore} is null or ${table.homePenaltyScore} >= 0) and (${table.awayPenaltyScore} is null or ${table.awayPenaltyScore} >= 0)`,
    ),
  ],
);

/**
 * Administrator-maintained league table. One row per club entry per season;
 * played and points are derived values checked by the database so a manual
 * edit cannot store an inconsistent row.
 */
export const competitionStandings = pgTable(
  "competition_standings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    competitionSeasonId: uuid("competition_season_id")
      .notNull()
      .references(() => competitionSeasons.id, { onDelete: "cascade" }),
    competitionEntryId: uuid("competition_entry_id")
      .notNull()
      .references(() => competitionEntries.id, { onDelete: "cascade" }),
    position: smallint("position").notNull(),
    played: smallint("played").default(0).notNull(),
    won: smallint("won").default(0).notNull(),
    drawn: smallint("drawn").default(0).notNull(),
    lost: smallint("lost").default(0).notNull(),
    goalsFor: smallint("goals_for").default(0).notNull(),
    goalsAgainst: smallint("goals_against").default(0).notNull(),
    pointsAdjustment: smallint("points_adjustment").default(0).notNull(),
    points: smallint("points").default(0).notNull(),
    throughMatchweek: smallint("through_matchweek"),
    updatedBy: text("updated_by").notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("competition_standings_season_entry_unique").on(
      table.competitionSeasonId,
      table.competitionEntryId,
    ),
    uniqueIndex("competition_standings_season_position_unique").on(
      table.competitionSeasonId,
      table.position,
    ),
    check(
      "competition_standings_values_check",
      sql`${table.position} >= 1 and ${table.won} >= 0 and ${table.drawn} >= 0 and ${table.lost} >= 0 and ${table.goalsFor} >= 0 and ${table.goalsAgainst} >= 0 and (${table.throughMatchweek} is null or ${table.throughMatchweek} >= 1)`,
    ),
    check(
      "competition_standings_played_check",
      sql`${table.played} = ${table.won} + ${table.drawn} + ${table.lost}`,
    ),
    check(
      "competition_standings_points_check",
      sql`${table.points} = ${table.won} * 3 + ${table.drawn} + ${table.pointsAdjustment}`,
    ),
  ],
);

export const standingsCompetitions = pgTable("standings_competitions", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: varchar("slug", { length: 64 }).notNull().unique(),
  nameTh: text("name_th").notNull(),
  nameEn: text("name_en").notNull(),
  ...timestamps,
});

export const standingsSeasons = pgTable(
  "standings_seasons",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    competitionId: uuid("competition_id")
      .notNull()
      .references(() => standingsCompetitions.id),
    slug: varchar("slug", { length: 64 }).notNull(),
    label: varchar("label", { length: 40 }).notNull(),
    isCurrent: boolean("is_current").default(false).notNull(),
    isPublished: boolean("is_published").default(false).notNull(),
    isFeatured: boolean("is_featured").default(false).notNull(),
    snapshot: jsonb("snapshot").$type<StandingsSnapshot>(),
    snapshotRevision: uuid("snapshot_revision"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("standings_seasons_competition_slug_unique").on(
      table.competitionId,
      table.slug,
    ),
    uniqueIndex("standings_seasons_current_unique")
      .on(table.competitionId)
      .where(sql`${table.isCurrent}`),
    uniqueIndex("standings_seasons_one_featured")
      .on(table.isFeatured)
      .where(sql`${table.isFeatured}`),
    check(
      "standings_seasons_featured_published_check",
      sql`not ${table.isFeatured} or ${table.isPublished}`,
    ),
    check(
      "standings_seasons_current_published_check",
      sql`not ${table.isCurrent} or ${table.isPublished}`,
    ),
    check(
      "standings_seasons_snapshot_revision_check",
      sql`(${table.snapshot} is null) = (${table.snapshotRevision} is null)`,
    ),
    check(
      "standings_seasons_nonempty_tables_check",
      sql`${table.snapshot} is null or (jsonb_array_length(${table.snapshot}->'groups') > 0) is true`,
    ),
  ],
);

export const competitionPlayerSeasonStats = pgTable(
  "competition_player_season_stats",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    competitionSeasonId: uuid("competition_season_id")
      .notNull()
      .references(() => competitionSeasons.id, { onDelete: "cascade" }),
    competitionEntryId: uuid("competition_entry_id")
      .notNull()
      .references(() => competitionEntries.id, { onDelete: "cascade" }),
    playerId: uuid("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    sourceName: text("source_name").notNull(),
    sourceUrl: text("source_url").notNull(),
    sourceExternalId: text("source_external_id").notNull(),
    sourcePersonId: text("source_person_id").notNull(),
    matchMethod: varchar("match_method", { length: 40 }).notNull(),
    appearances: smallint("appearances").default(0).notNull(),
    starts: smallint("starts").default(0).notNull(),
    minutes: integer("minutes").default(0).notNull(),
    goals: smallint("goals").default(0).notNull(),
    sourceAssists: smallint("source_assists").default(0).notNull(),
    cleanSheets: smallint("clean_sheets").default(0).notNull(),
    goalsConceded: smallint("goals_conceded").default(0).notNull(),
    penaltyGoals: smallint("penalty_goals").default(0).notNull(),
    penaltyMisses: smallint("penalty_misses").default(0).notNull(),
    yellowCards: smallint("yellow_cards").default(0).notNull(),
    redCards: smallint("red_cards").default(0).notNull(),
    ownGoals: smallint("own_goals").default(0).notNull(),
    sourcePayload: jsonb("source_payload")
      .$type<Record<string, unknown>>()
      .notNull(),
    importedAt: timestamp("imported_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("competition_player_season_stats_source_unique").on(
      table.competitionSeasonId,
      table.sourceName,
      table.sourceExternalId,
    ),
    index("competition_player_season_stats_player_idx").on(
      table.competitionSeasonId,
      table.playerId,
    ),
    index("competition_player_season_stats_entry_idx").on(
      table.competitionSeasonId,
      table.competitionEntryId,
    ),
    check(
      "competition_player_season_stats_nonnegative_check",
      sql`${table.appearances} >= 0 and ${table.starts} >= 0 and ${table.minutes} >= 0 and ${table.goals} >= 0 and ${table.sourceAssists} >= 0 and ${table.cleanSheets} >= 0 and ${table.goalsConceded} >= 0 and ${table.penaltyGoals} >= 0 and ${table.penaltyMisses} >= 0 and ${table.yellowCards} >= 0 and ${table.redCards} >= 0 and ${table.ownGoals} >= 0`,
    ),
  ],
);

export const fantasySeasons = pgTable(
  "fantasy_seasons",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    competitionSeasonId: uuid("competition_season_id")
      .notNull()
      .references(() => competitionSeasons.id, { onDelete: "cascade" }),
    slug: varchar("slug", { length: 80 }).notNull(),
    nameTh: text("name_th").notNull(),
    nameEn: text("name_en").notNull(),
    squadSize: smallint("squad_size").default(15).notNull(),
    sameClubLimit: smallint("same_club_limit").default(3).notNull(),
    foreignPlayerLimit: smallint("foreign_player_limit").default(7).notNull(),
    weeklyFreeTransfers: smallint("weekly_free_transfers").default(2).notNull(),
    maximumFreeTransfers: smallint("maximum_free_transfers")
      .default(4)
      .notNull(),
    transferPointCost: smallint("transfer_point_cost").default(4).notNull(),
    maximumChargeableTransfers: smallint("maximum_chargeable_transfers")
      .default(3)
      .notNull(),
    deadlineOffsetMinutes: smallint("deadline_offset_minutes")
      .default(90)
      .notNull(),
    chipUsesPerSeason: smallint("chip_uses_per_season").default(2).notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("fantasy_seasons_competition_season_unique").on(
      table.competitionSeasonId,
    ),
    uniqueIndex("fantasy_seasons_slug_unique").on(table.slug),
    check("fantasy_seasons_squad_size_check", sql`${table.squadSize} > 0`),
    check(
      "fantasy_seasons_limits_check",
      sql`${table.sameClubLimit} > 0 and ${table.foreignPlayerLimit} >= 0 and ${table.weeklyFreeTransfers} >= 0 and ${table.maximumFreeTransfers} >= ${table.weeklyFreeTransfers}`,
    ),
    check(
      "fantasy_seasons_transfer_cost_check",
      sql`${table.transferPointCost} >= 0 and ${table.maximumChargeableTransfers} >= 0 and ${table.deadlineOffsetMinutes} >= 0 and ${table.chipUsesPerSeason} > 0`,
    ),
  ],
);

export const fantasyGameweeks = pgTable(
  "fantasy_gameweeks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fantasySeasonId: uuid("fantasy_season_id")
      .notNull()
      .references(() => fantasySeasons.id, { onDelete: "cascade" }),
    number: smallint("number").notNull(),
    deadlineAt: timestamp("deadline_at", { withTimezone: true }).notNull(),
    status: fantasyGameweekStatusEnum("status").default("planned").notNull(),
    scoreComplete: boolean("score_complete").default(false).notNull(),
    tierRulesVersion: varchar("tier_rules_version", { length: 32 })
      .$type<"four-tier-v1" | "two-tier-v1">()
      .default("two-tier-v1")
      .notNull(),
    averagePoints: integer("average_points").default(0).notNull(),
    highestPoints: integer("highest_points").default(0).notNull(),
    finalizedAt: timestamp("finalized_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("fantasy_gameweeks_id_season_unique").on(
      table.id,
      table.fantasySeasonId,
    ),
    uniqueIndex("fantasy_gameweeks_season_number_unique").on(
      table.fantasySeasonId,
      table.number,
    ),
    uniqueIndex("fantasy_gameweeks_one_open_per_season_unique")
      .on(table.fantasySeasonId)
      .where(sql`${table.status} = 'open'`),
    index("fantasy_gameweeks_deadline_idx").on(table.deadlineAt),
    index("fantasy_gameweeks_status_idx").on(table.status),
    check("fantasy_gameweeks_number_check", sql`${table.number} > 0`),
    check(
      "fantasy_gameweeks_tier_rules_check",
      sql`${table.tierRulesVersion} in ('four-tier-v1', 'two-tier-v1')`,
    ),
  ],
);

export const fantasyTierDefinitions = pgTable(
  "fantasy_tier_definitions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fantasySeasonId: uuid("fantasy_season_id")
      .notNull()
      .references(() => fantasySeasons.id, { onDelete: "cascade" }),
    level: smallint("level").notNull(),
    slotCount: smallint("slot_count").notNull(),
    nameTh: text("name_th").notNull(),
    nameEn: text("name_en").notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("fantasy_tier_definitions_season_level_unique").on(
      table.fantasySeasonId,
      table.level,
    ),
    check(
      "fantasy_tier_definitions_values_check",
      sql`${table.level} > 0 and ${table.slotCount} >= 0`,
    ),
  ],
);

export const fantasyPlayers = pgTable(
  "fantasy_players",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fantasySeasonId: uuid("fantasy_season_id")
      .notNull()
      .references(() => fantasySeasons.id, { onDelete: "cascade" }),
    playerId: uuid("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "restrict" }),
    lockedPosition: playerPositionEnum("locked_position").notNull(),
    isThai: boolean("is_thai").default(false).notNull(),
    isAvailable: boolean("is_available").default(true).notNull(),
    nationalitySource: text("nationality_source"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("fantasy_players_id_season_unique").on(
      table.id,
      table.fantasySeasonId,
    ),
    uniqueIndex("fantasy_players_season_player_unique").on(
      table.fantasySeasonId,
      table.playerId,
    ),
    index("fantasy_players_season_available_idx").on(
      table.fantasySeasonId,
      table.isAvailable,
    ),
  ],
);

export const fantasyPlayerTiers = pgTable(
  "fantasy_player_tiers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fantasyPlayerId: uuid("fantasy_player_id")
      .notNull()
      .references(() => fantasyPlayers.id, { onDelete: "cascade" }),
    effectiveGameweekId: uuid("effective_gameweek_id")
      .notNull()
      .references(() => fantasyGameweeks.id, { onDelete: "restrict" }),
    level: smallint("level").notNull(),
    sourceName: text("source_name").notNull(),
    reason: text("reason"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("fantasy_player_tiers_player_gameweek_unique").on(
      table.fantasyPlayerId,
      table.effectiveGameweekId,
    ),
    index("fantasy_player_tiers_gameweek_idx").on(table.effectiveGameweekId),
    check("fantasy_player_tiers_level_check", sql`${table.level} > 0`),
  ],
);

export const fantasyGameweekPlayerPool = pgTable(
  "fantasy_gameweek_player_pool",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fantasySeasonId: uuid("fantasy_season_id").notNull(),
    fantasyGameweekId: uuid("fantasy_gameweek_id")
      .notNull()
      .references(() => fantasyGameweeks.id, { onDelete: "cascade" }),
    fantasyPlayerId: uuid("fantasy_player_id")
      .notNull()
      .references(() => fantasyPlayers.id, { onDelete: "restrict" }),
    clubIdSnapshot: uuid("club_id_snapshot")
      .notNull()
      .references(() => clubs.id, { onDelete: "restrict" }),
    positionSnapshot: playerPositionEnum("position_snapshot").notNull(),
    tierSnapshot: smallint("tier_snapshot").notNull(),
    isThaiSnapshot: boolean("is_thai_snapshot").notNull(),
    sourceName: text("source_name").notNull(),
    capturedAt: timestamp("captured_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    foreignKey({
      name: "fantasy_gameweek_pool_gameweek_season_fk",
      columns: [table.fantasyGameweekId, table.fantasySeasonId],
      foreignColumns: [fantasyGameweeks.id, fantasyGameweeks.fantasySeasonId],
    }).onDelete("cascade"),
    foreignKey({
      name: "fantasy_gameweek_pool_player_season_fk",
      columns: [table.fantasyPlayerId, table.fantasySeasonId],
      foreignColumns: [fantasyPlayers.id, fantasyPlayers.fantasySeasonId],
    }).onDelete("restrict"),
    uniqueIndex("fantasy_gameweek_pool_gameweek_player_unique").on(
      table.fantasyGameweekId,
      table.fantasyPlayerId,
    ),
    index("fantasy_gameweek_pool_gameweek_idx").on(table.fantasyGameweekId),
    check("fantasy_gameweek_pool_tier_check", sql`${table.tierSnapshot} > 0`),
  ],
);

export const fantasyGameweekOptimalTeams = pgTable(
  "fantasy_gameweek_optimal_teams",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fantasySeasonId: uuid("fantasy_season_id").notNull(),
    fantasyGameweekId: uuid("fantasy_gameweek_id")
      .notNull()
      .references(() => fantasyGameweeks.id, { onDelete: "cascade" }),
    status: fantasyScoreStatusEnum("status").notNull(),
    lineupPoints: integer("lineup_points").notNull(),
    benchPoints: integer("bench_points").notNull(),
    captainBonus: integer("captain_bonus").notNull(),
    totalPoints: integer("total_points").notNull(),
    autoSubstitutions: jsonb("auto_substitutions")
      .$type<Array<{ out: string; in: string }>>()
      .default([])
      .notNull(),
    countedPlayerIds: jsonb("counted_player_ids")
      .$type<string[]>()
      .default([])
      .notNull(),
    playerPoolSize: integer("player_pool_size").notNull(),
    playerPoolSource: text("player_pool_source").notNull(),
    algorithmVersion: text("algorithm_version")
      .default("score-only-v1")
      .notNull(),
    computedAt: timestamp("computed_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    ...timestamps,
  },
  (table) => [
    foreignKey({
      name: "fantasy_optimal_team_gameweek_season_fk",
      columns: [table.fantasyGameweekId, table.fantasySeasonId],
      foreignColumns: [fantasyGameweeks.id, fantasyGameweeks.fantasySeasonId],
    }).onDelete("cascade"),
    uniqueIndex("fantasy_optimal_team_gameweek_unique").on(
      table.fantasyGameweekId,
    ),
    uniqueIndex("fantasy_optimal_team_id_gameweek_unique").on(
      table.id,
      table.fantasyGameweekId,
    ),
    check(
      "fantasy_optimal_team_pool_size_check",
      sql`${table.playerPoolSize} > 0`,
    ),
  ],
);

export const fantasyGameweekOptimalTeamPlayers = pgTable(
  "fantasy_gameweek_optimal_team_players",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    optimalTeamId: uuid("optimal_team_id")
      .notNull()
      .references(() => fantasyGameweekOptimalTeams.id, {
        onDelete: "cascade",
      }),
    fantasyGameweekId: uuid("fantasy_gameweek_id").notNull(),
    fantasyPlayerId: uuid("fantasy_player_id").notNull(),
    lineupRole: fantasyLineupRoleEnum("lineup_role").notNull(),
    benchOrder: smallint("bench_order"),
    captainRole: fantasyCaptainRoleEnum("captain_role")
      .default("none")
      .notNull(),
    minutes: integer("minutes").default(0).notNull(),
    totalPoints: integer("total_points").default(0).notNull(),
    breakdown: jsonb("breakdown")
      .$type<Record<string, number>>()
      .default({})
      .notNull(),
    ...timestamps,
  },
  (table) => [
    foreignKey({
      name: "fantasy_optimal_member_team_gameweek_fk",
      columns: [table.optimalTeamId, table.fantasyGameweekId],
      foreignColumns: [
        fantasyGameweekOptimalTeams.id,
        fantasyGameweekOptimalTeams.fantasyGameweekId,
      ],
    }).onDelete("cascade"),
    foreignKey({
      name: "fantasy_optimal_member_pool_fk",
      columns: [table.fantasyGameweekId, table.fantasyPlayerId],
      foreignColumns: [
        fantasyGameweekPlayerPool.fantasyGameweekId,
        fantasyGameweekPlayerPool.fantasyPlayerId,
      ],
    }).onDelete("restrict"),
    uniqueIndex("fantasy_optimal_member_team_player_unique").on(
      table.optimalTeamId,
      table.fantasyPlayerId,
    ),
    uniqueIndex("fantasy_optimal_member_bench_unique")
      .on(table.optimalTeamId, table.benchOrder)
      .where(sql`${table.lineupRole} = 'bench'`),
    uniqueIndex("fantasy_optimal_member_captain_unique")
      .on(table.optimalTeamId, table.captainRole)
      .where(sql`${table.captainRole} <> 'none'`),
    index("fantasy_optimal_member_team_role_idx").on(
      table.optimalTeamId,
      table.lineupRole,
    ),
    check(
      "fantasy_optimal_member_bench_captain_check",
      sql`${table.lineupRole} <> 'bench' or ${table.captainRole} = 'none'`,
    ),
    check(
      "fantasy_optimal_member_bench_order_check",
      sql`(${table.lineupRole} = 'starter' and ${table.benchOrder} is null) or (${table.lineupRole} = 'bench' and ${table.benchOrder} is not null and ${table.benchOrder} between 0 and 3)`,
    ),
    check("fantasy_optimal_member_minutes_check", sql`${table.minutes} >= 0`),
  ],
);

export const fantasyRankingRuns = pgTable(
  "fantasy_ranking_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fantasySeasonId: uuid("fantasy_season_id")
      .notNull()
      .references(() => fantasySeasons.id, { onDelete: "cascade" }),
    effectiveGameweekId: uuid("effective_gameweek_id")
      .notNull()
      .references(() => fantasyGameweeks.id, { onDelete: "restrict" }),
    version: varchar("version", { length: 80 }).notNull(),
    status: fantasyRankingStatusEnum("status").default("draft").notNull(),
    modelVersion: varchar("model_version", { length: 80 }).notNull(),
    dataCutoff: date("data_cutoff", { mode: "string" }).notNull(),
    totalPlayers: integer("total_players").notNull(),
    levelOneCount: integer("level_one_count").notNull(),
    levelTwoCount: integer("level_two_count").notNull(),
    levelThreeCount: integer("level_three_count").default(0).notNull(),
    sourceName: text("source_name").notNull(),
    sourceUrls: jsonb("source_urls").$type<string[]>().default([]).notNull(),
    configuration: jsonb("configuration")
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    notes: text("notes"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("fantasy_ranking_runs_season_version_unique").on(
      table.fantasySeasonId,
      table.version,
    ),
    uniqueIndex("fantasy_ranking_runs_one_published_per_season_unique")
      .on(table.fantasySeasonId)
      .where(sql`${table.status} = 'published'`),
    index("fantasy_ranking_runs_season_status_idx").on(
      table.fantasySeasonId,
      table.status,
    ),
    index("fantasy_ranking_runs_effective_gameweek_idx").on(
      table.effectiveGameweekId,
    ),
    check(
      "fantasy_ranking_runs_counts_check",
      sql`${table.totalPlayers} > 0 and ${table.levelOneCount} >= 0 and ${table.levelTwoCount} >= 0 and ${table.levelThreeCount} >= 0 and ${table.levelOneCount} + ${table.levelTwoCount} + ${table.levelThreeCount} <= ${table.totalPlayers}`,
    ),
    check(
      "fantasy_ranking_runs_published_at_check",
      sql`(${table.status} = 'published' and ${table.publishedAt} is not null) or (${table.status} <> 'published')`,
    ),
  ],
);

export const fantasyPlayerRankings = pgTable(
  "fantasy_player_rankings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    rankingRunId: uuid("ranking_run_id")
      .notNull()
      .references(() => fantasyRankingRuns.id, { onDelete: "cascade" }),
    fantasyPlayerId: uuid("fantasy_player_id")
      .notNull()
      .references(() => fantasyPlayers.id, { onDelete: "cascade" }),
    overallRank: integer("overall_rank").notNull(),
    positionRank: integer("position_rank").notNull(),
    positionSnapshot: playerPositionEnum("position_snapshot").notNull(),
    tierLevel: smallint("tier_level").notNull(),
    modelProjectedPoints: doublePrecision("model_projected_points").notNull(),
    manualAdjustment: doublePrecision("manual_adjustment").default(0).notNull(),
    projectedPoints: doublePrecision("projected_points").notNull(),
    projectedMinutes: integer("projected_minutes").notNull(),
    previousSeasonPoints: doublePrecision("previous_season_points").notNull(),
    previousSeasonMinutes: integer("previous_season_minutes").notNull(),
    marketValueEur: integer("market_value_eur"),
    confidence: fantasyRankingConfidenceEnum("confidence").notNull(),
    matchMethod: varchar("match_method", { length: 32 }).notNull(),
    matchScore: doublePrecision("match_score"),
    sourcePlayerIds: jsonb("source_player_ids")
      .$type<Array<Record<string, string | number>>>()
      .default([])
      .notNull(),
    sourceFacts: jsonb("source_facts")
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    modelComponents: jsonb("model_components")
      .$type<Record<string, number>>()
      .default({})
      .notNull(),
    reason: text("reason").notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("fantasy_player_rankings_run_player_unique").on(
      table.rankingRunId,
      table.fantasyPlayerId,
    ),
    uniqueIndex("fantasy_player_rankings_run_rank_unique").on(
      table.rankingRunId,
      table.overallRank,
    ),
    uniqueIndex("fantasy_player_rankings_run_position_rank_unique").on(
      table.rankingRunId,
      table.positionSnapshot,
      table.positionRank,
    ),
    index("fantasy_player_rankings_player_idx").on(table.fantasyPlayerId),
    index("fantasy_player_rankings_run_tier_idx").on(
      table.rankingRunId,
      table.tierLevel,
    ),
    check(
      "fantasy_player_rankings_values_check",
      sql`${table.overallRank} > 0 and ${table.positionRank} > 0 and ${table.tierLevel} > 0 and ${table.projectedMinutes} >= 0 and ${table.previousSeasonMinutes} >= 0 and ${table.projectedPoints} >= 0 and ${table.modelProjectedPoints} >= 0 and ${table.previousSeasonPoints} >= 0 and (${table.marketValueEur} is null or ${table.marketValueEur} >= 0) and (${table.matchScore} is null or (${table.matchScore} >= 0 and ${table.matchScore} <= 1))`,
    ),
  ],
);

export const fantasyManagers = pgTable(
  "fantasy_managers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    authUserId: text("auth_user_id").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    status: fantasyManagerStatusEnum("status").default("guest").notNull(),
    isBot: boolean("is_bot").default(false).notNull(),
    botKey: text("bot_key"),
    botBatchKey: text("bot_batch_key"),
    preferredLanguage: varchar("preferred_language", { length: 2 }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("fantasy_managers_auth_user_unique").on(table.authUserId),
    index("fantasy_managers_status_idx").on(table.status),
    uniqueIndex("fantasy_managers_bot_key_unique").on(table.botKey),
    index("fantasy_managers_bot_batch_idx").on(table.botBatchKey),
    check(
      "fantasy_managers_bot_identity_check",
      sql`(${table.isBot} and ${table.status}::text = 'bot' and ${table.authUserId} is null and ${table.botKey} is not null and length(trim(${table.botKey})) > 0 and ${table.botBatchKey} is not null and length(trim(${table.botBatchKey})) > 0) or (not ${table.isBot} and ${table.status}::text <> 'bot' and ${table.botKey} is null and ${table.botBatchKey} is null)`,
    ),
    check(
      "fantasy_managers_preferred_language_check",
      sql`${table.preferredLanguage} is null or ${table.preferredLanguage} in ('th', 'en')`,
    ),
  ],
);

export const fantasyTeams = pgTable(
  "fantasy_teams",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fantasySeasonId: uuid("fantasy_season_id")
      .notNull()
      .references(() => fantasySeasons.id, { onDelete: "cascade" }),
    managerId: uuid("manager_id")
      .notNull()
      .references(() => fantasyManagers.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    freeTransfers: smallint("free_transfers").default(0).notNull(),
    nameChangesUsed: smallint("name_changes_used").default(0).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("fantasy_teams_id_season_unique").on(
      table.id,
      table.fantasySeasonId,
    ),
    uniqueIndex("fantasy_teams_season_manager_unique").on(
      table.fantasySeasonId,
      table.managerId,
    ),
    uniqueIndex("fantasy_teams_season_name_unique").on(
      table.fantasySeasonId,
      sql`lower(${table.name})`,
    ),
    index("fantasy_teams_season_active_idx").on(
      table.fantasySeasonId,
      table.isActive,
    ),
    check(
      "fantasy_teams_free_transfers_check",
      sql`${table.freeTransfers} >= 0`,
    ),
    check(
      "fantasy_teams_name_changes_check",
      sql`${table.nameChangesUsed} between 0 and 3`,
    ),
  ],
);

export const fantasyTeamSelections = pgTable(
  "fantasy_team_selections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fantasySeasonId: uuid("fantasy_season_id").notNull(),
    fantasyTeamId: uuid("fantasy_team_id")
      .notNull()
      .references(() => fantasyTeams.id, { onDelete: "cascade" }),
    fantasyGameweekId: uuid("fantasy_gameweek_id")
      .notNull()
      .references(() => fantasyGameweeks.id, { onDelete: "cascade" }),
    status: fantasySelectionStatusEnum("status").default("draft").notNull(),
    activeChip: fantasyChipEnum("active_chip"),
    freeTransfersBefore: smallint("free_transfers_before").default(0).notNull(),
    freeTransfersAfter: smallint("free_transfers_after"),
    netTransferCount: smallint("net_transfer_count").default(0).notNull(),
    transferPoints: smallint("transfer_points").default(0).notNull(),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    foreignKey({
      name: "fantasy_selection_team_season_fk",
      columns: [table.fantasyTeamId, table.fantasySeasonId],
      foreignColumns: [fantasyTeams.id, fantasyTeams.fantasySeasonId],
    }).onDelete("cascade"),
    foreignKey({
      name: "fantasy_selection_gameweek_season_fk",
      columns: [table.fantasyGameweekId, table.fantasySeasonId],
      foreignColumns: [fantasyGameweeks.id, fantasyGameweeks.fantasySeasonId],
    }).onDelete("cascade"),
    uniqueIndex("fantasy_team_selections_id_season_unique").on(
      table.id,
      table.fantasySeasonId,
    ),
    uniqueIndex("fantasy_team_selections_team_gameweek_unique").on(
      table.fantasyTeamId,
      table.fantasyGameweekId,
    ),
    index("fantasy_team_selections_gameweek_status_idx").on(
      table.fantasyGameweekId,
      table.status,
    ),
    check(
      "fantasy_team_selections_transfer_values_check",
      sql`${table.freeTransfersBefore} >= 0 and (${table.freeTransfersAfter} is null or ${table.freeTransfersAfter} >= 0) and ${table.netTransferCount} >= 0 and ${table.transferPoints} >= 0`,
    ),
  ],
);

export const deadlineReminderPreferences = pgTable(
  "deadline_reminder_preferences",
  {
    authUserId: text("auth_user_id")
      .primaryKey()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    unsubscribedAt: timestamp("unsubscribed_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
);

export const deadlineReminderSuppressions = pgTable(
  "deadline_reminder_suppressions",
  {
    authUserId: text("auth_user_id")
      .primaryKey()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    reason: varchar("reason", { length: 24 }).notNull(),
    providerMessageId: text("provider_message_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    check(
      "deadline_reminder_suppressions_reason_check",
      sql`${table.reason} in ('bounce', 'complaint', 'suppressed', 'manual')`,
    ),
  ],
);

export const deadlineReminderCampaigns = pgTable(
  "deadline_reminder_campaigns",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fantasyGameweekId: uuid("fantasy_gameweek_id")
      .notNull()
      .references(() => fantasyGameweeks.id, { onDelete: "restrict" }),
    audience: varchar("audience", { length: 32 }).notNull(),
    deadlineAtSnapshot: timestamp("deadline_at_snapshot", {
      withTimezone: true,
    }).notNull(),
    subjectSnapshot: text("subject_snapshot").notNull(),
    templateHash: varchar("template_hash", { length: 64 }).notNull(),
    createdByAuthUserId: text("created_by_auth_user_id").references(
      () => authUsers.id,
      { onDelete: "set null" },
    ),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("deadline_reminder_campaigns_gameweek_audience_unique").on(
      table.fantasyGameweekId,
      table.audience,
    ),
    check(
      "deadline_reminder_campaigns_audience_check",
      sql`${table.audience} in ('previous-unsaved', 'previous-complete', 'ever-complete', 'all-members')`,
    ),
  ],
);

export const deadlineReminderRecipients = pgTable(
  "deadline_reminder_recipients",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => deadlineReminderCampaigns.id, { onDelete: "restrict" }),
    fantasyGameweekId: uuid("fantasy_gameweek_id")
      .notNull()
      .references(() => fantasyGameweeks.id, { onDelete: "restrict" }),
    authUserId: text("auth_user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    emailHash: varchar("email_hash", { length: 64 }).notNull(),
    status: varchar("status", { length: 24 }).default("pending").notNull(),
    providerMessageId: text("provider_message_id"),
    errorCode: varchar("error_code", { length: 48 }),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("deadline_reminder_recipients_gameweek_user_unique").on(
      table.fantasyGameweekId,
      table.authUserId,
    ),
    index("deadline_reminder_recipients_campaign_status_idx").on(
      table.campaignId,
      table.status,
    ),
    uniqueIndex("deadline_reminder_recipients_provider_message_unique").on(
      table.providerMessageId,
    ),
    check(
      "deadline_reminder_recipients_status_check",
      sql`${table.status} in ('pending', 'sending', 'accepted', 'delivered', 'bounced', 'complained', 'suppressed', 'skipped', 'failed', 'uncertain')`,
    ),
  ],
);

export const deadlineReminderWebhookEvents = pgTable(
  "deadline_reminder_webhook_events",
  {
    id: text("id").primaryKey(),
    type: varchar("type", { length: 40 }).notNull(),
    providerMessageId: text("provider_message_id"),
    receivedAt: timestamp("received_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
);

export const fantasyTeamSelectionPlayers = pgTable(
  "fantasy_team_selection_players",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fantasySeasonId: uuid("fantasy_season_id").notNull(),
    selectionId: uuid("selection_id")
      .notNull()
      .references(() => fantasyTeamSelections.id, { onDelete: "cascade" }),
    fantasyPlayerId: uuid("fantasy_player_id")
      .notNull()
      .references(() => fantasyPlayers.id, { onDelete: "restrict" }),
    clubIdSnapshot: uuid("club_id_snapshot")
      .notNull()
      .references(() => clubs.id, { onDelete: "restrict" }),
    positionSnapshot: playerPositionEnum("position_snapshot").notNull(),
    tierSnapshot: smallint("tier_snapshot").notNull(),
    isThaiSnapshot: boolean("is_thai_snapshot").notNull(),
    lineupRole: fantasyLineupRoleEnum("lineup_role").notNull(),
    benchOrder: smallint("bench_order"),
    captainRole: fantasyCaptainRoleEnum("captain_role")
      .default("none")
      .notNull(),
    ...timestamps,
  },
  (table) => [
    foreignKey({
      name: "fantasy_member_selection_season_fk",
      columns: [table.selectionId, table.fantasySeasonId],
      foreignColumns: [
        fantasyTeamSelections.id,
        fantasyTeamSelections.fantasySeasonId,
      ],
    }).onDelete("cascade"),
    foreignKey({
      name: "fantasy_member_player_season_fk",
      columns: [table.fantasyPlayerId, table.fantasySeasonId],
      foreignColumns: [fantasyPlayers.id, fantasyPlayers.fantasySeasonId],
    }).onDelete("restrict"),
    uniqueIndex("fantasy_selection_players_bench_unique")
      .on(table.selectionId, table.benchOrder)
      .where(sql`${table.lineupRole} = 'bench'`),
    uniqueIndex("fantasy_selection_players_captain_unique")
      .on(table.selectionId, table.captainRole)
      .where(sql`${table.captainRole} <> 'none'`),
    check(
      "fantasy_selection_players_bench_captain_check",
      sql`${table.lineupRole} <> 'bench' or ${table.captainRole} = 'none'`,
    ),
    uniqueIndex("fantasy_selection_players_selection_player_unique").on(
      table.selectionId,
      table.fantasyPlayerId,
    ),
    index("fantasy_selection_players_selection_role_idx").on(
      table.selectionId,
      table.lineupRole,
    ),
    check(
      "fantasy_selection_players_tier_check",
      sql`${table.tierSnapshot} > 0`,
    ),
    check(
      "fantasy_selection_players_bench_order_check",
      sql`(${table.lineupRole} = 'starter' and ${table.benchOrder} is null) or (${table.lineupRole} = 'bench' and ${table.benchOrder} is not null and ${table.benchOrder} between 0 and 3)`,
    ),
  ],
);

export const cronHeartbeats = pgTable("cron_heartbeats", {
  job: text("job").primaryKey(),
  monitoringStartedAt: timestamp("monitoring_started_at", {
    withTimezone: true,
  })
    .defaultNow()
    .notNull(),
  lastSucceededAt: timestamp("last_succeeded_at", { withTimezone: true }),
});

export const fantasyPlayerOwnerships = pgTable(
  "fantasy_player_ownerships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fantasySeasonId: uuid("fantasy_season_id").notNull(),
    fantasyGameweekId: uuid("fantasy_gameweek_id")
      .notNull()
      .references(() => fantasyGameweeks.id, { onDelete: "cascade" }),
    fantasyPlayerId: uuid("fantasy_player_id")
      .notNull()
      .references(() => fantasyPlayers.id, { onDelete: "cascade" }),
    selectedTeamCount: integer("selected_team_count").default(0).notNull(),
    countedTeamCount: integer("counted_team_count").default(0).notNull(),
    selectedPercent: doublePrecision("selected_percent").default(0).notNull(),
    calculatedAt: timestamp("calculated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    ...timestamps,
  },
  (table) => [
    foreignKey({
      name: "fantasy_ownership_gameweek_season_fk",
      columns: [table.fantasyGameweekId, table.fantasySeasonId],
      foreignColumns: [fantasyGameweeks.id, fantasyGameweeks.fantasySeasonId],
    }).onDelete("cascade"),
    foreignKey({
      name: "fantasy_ownership_player_season_fk",
      columns: [table.fantasyPlayerId, table.fantasySeasonId],
      foreignColumns: [fantasyPlayers.id, fantasyPlayers.fantasySeasonId],
    }).onDelete("cascade"),
    uniqueIndex("fantasy_player_ownerships_gameweek_player_unique").on(
      table.fantasyGameweekId,
      table.fantasyPlayerId,
    ),
    index("fantasy_player_ownerships_gameweek_percent_idx").on(
      table.fantasyGameweekId,
      table.selectedPercent,
    ),
    check(
      "fantasy_player_ownerships_counts_check",
      sql`${table.selectedTeamCount} >= 0 and ${table.countedTeamCount} >= 0 and ${table.selectedTeamCount} <= ${table.countedTeamCount}`,
    ),
    check(
      "fantasy_player_ownerships_percent_check",
      sql`${table.selectedPercent} >= 0 and ${table.selectedPercent} <= 100`,
    ),
  ],
);

export const fantasyTransferRevisions = pgTable(
  "fantasy_transfer_revisions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    selectionId: uuid("selection_id")
      .notNull()
      .references(() => fantasyTeamSelections.id, { onDelete: "cascade" }),
    revision: integer("revision").notNull(),
    status: fantasyRevisionStatusEnum("status").default("confirmed").notNull(),
    squad: jsonb("squad").$type<string[]>().notNull(),
    lineup: jsonb("lineup").$type<Record<string, unknown>>().notNull(),
    activeChip: fantasyChipEnum("active_chip"),
    netTransferCount: smallint("net_transfer_count").default(0).notNull(),
    transferPoints: smallint("transfer_points").default(0).notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("fantasy_transfer_revisions_selection_revision_unique").on(
      table.selectionId,
      table.revision,
    ),
    check(
      "fantasy_transfer_revisions_values_check",
      sql`${table.revision} > 0 and ${table.netTransferCount} >= 0 and ${table.transferPoints} >= 0`,
    ),
  ],
);

export const fantasyPlayerMatchStats = pgTable(
  "fantasy_player_match_stats",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fixtureId: uuid("fixture_id")
      .notNull()
      .references(() => fixtures.id, { onDelete: "cascade" }),
    fantasyPlayerId: uuid("fantasy_player_id")
      .notNull()
      .references(() => fantasyPlayers.id, { onDelete: "cascade" }),
    status: fantasyStatsStatusEnum("status").default("imported").notNull(),
    sourceName: text("source_name").notNull(),
    minutes: smallint("minutes").default(0).notNull(),
    goals: smallint("goals").default(0).notNull(),
    sourceAssists: smallint("source_assists").default(0).notNull(),
    fantasyAssists: smallint("fantasy_assists"),
    goalsConcededWhilePlaying: smallint("goals_conceded_while_playing")
      .default(0)
      .notNull(),
    saves: smallint("saves").default(0).notNull(),
    penaltySaves: smallint("penalty_saves").default(0).notNull(),
    penaltyMisses: smallint("penalty_misses").default(0).notNull(),
    yellowCards: smallint("yellow_cards").default(0).notNull(),
    redCards: smallint("red_cards").default(0).notNull(),
    ownGoals: smallint("own_goals").default(0).notNull(),
    sourcePayload: jsonb("source_payload").$type<Record<string, unknown>>(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("fantasy_player_match_stats_fixture_player_unique").on(
      table.fixtureId,
      table.fantasyPlayerId,
    ),
    index("fantasy_player_match_stats_fixture_status_idx").on(
      table.fixtureId,
      table.status,
    ),
    check(
      "fantasy_player_match_stats_nonnegative_check",
      sql`${table.minutes} >= 0 and ${table.goals} >= 0 and ${table.sourceAssists} >= 0 and (${table.fantasyAssists} is null or ${table.fantasyAssists} >= 0) and ${table.goalsConcededWhilePlaying} >= 0 and ${table.saves} >= 0 and ${table.penaltySaves} >= 0 and ${table.penaltyMisses} >= 0 and ${table.yellowCards} >= 0 and ${table.redCards} >= 0 and ${table.ownGoals} >= 0`,
    ),
  ],
);

export const fantasyStatOverrides = pgTable(
  "fantasy_stat_overrides",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    playerMatchStatsId: uuid("player_match_stats_id")
      .notNull()
      .references(() => fantasyPlayerMatchStats.id, { onDelete: "cascade" }),
    fieldName: varchar("field_name", { length: 80 }).notNull(),
    previousValue: jsonb("previous_value"),
    nextValue: jsonb("next_value").notNull(),
    reason: text("reason").notNull(),
    changedBy: text("changed_by").notNull(),
    ...timestamps,
  },
  (table) => [
    index("fantasy_stat_overrides_stats_created_idx").on(
      table.playerMatchStatsId,
      table.createdAt,
    ),
  ],
);

export const fantasyPlayerMatchPoints = pgTable(
  "fantasy_player_match_points",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    playerMatchStatsId: uuid("player_match_stats_id")
      .notNull()
      .references(() => fantasyPlayerMatchStats.id, { onDelete: "cascade" }),
    breakdown: jsonb("breakdown").$type<Record<string, number>>().notNull(),
    totalPoints: integer("total_points").notNull(),
    computedAt: timestamp("computed_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("fantasy_player_match_points_stats_unique").on(
      table.playerMatchStatsId,
    ),
  ],
);

export const fantasyTeamGameweekScores = pgTable(
  "fantasy_team_gameweek_scores",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    selectionId: uuid("selection_id")
      .notNull()
      .references(() => fantasyTeamSelections.id, { onDelete: "cascade" }),
    status: fantasyScoreStatusEnum("status").default("provisional").notNull(),
    lineupPoints: integer("lineup_points").default(0).notNull(),
    benchPoints: integer("bench_points").default(0).notNull(),
    captainBonus: integer("captain_bonus").default(0).notNull(),
    transferPoints: integer("transfer_points").default(0).notNull(),
    totalPoints: integer("total_points").default(0).notNull(),
    autoSubstitutions: jsonb("auto_substitutions")
      .$type<Array<{ out: string; in: string }>>()
      .default([])
      .notNull(),
    computedAt: timestamp("computed_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("fantasy_team_gameweek_scores_selection_unique").on(
      table.selectionId,
    ),
    index("fantasy_team_gameweek_scores_total_idx").on(table.totalPoints),
  ],
);

export const fantasyLeagues = pgTable(
  "fantasy_leagues",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fantasySeasonId: uuid("fantasy_season_id")
      .notNull()
      .references(() => fantasySeasons.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: fantasyLeagueTypeEnum("type").notNull(),
    ownerTeamId: uuid("owner_team_id").references(() => fantasyTeams.id, {
      onDelete: "restrict",
    }),
    inviteCode: varchar("invite_code", { length: 8 }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("fantasy_leagues_invite_code_unique").on(table.inviteCode),
    uniqueIndex("fantasy_leagues_overall_season_unique")
      .on(table.fantasySeasonId)
      .where(sql`${table.type} = 'overall'`),
    index("fantasy_leagues_season_type_idx").on(
      table.fantasySeasonId,
      table.type,
    ),
    index("fantasy_leagues_owner_idx").on(table.ownerTeamId),
    check(
      "fantasy_leagues_name_length_check",
      sql`char_length(${table.name}) between 3 and 40`,
    ),
    // PostgreSQL accepts UNKNOWN for a CHECK, so the format regex alone
    // does not reject a missing private invite.
    check(
      "fantasy_leagues_private_invite_required",
      sql`${table.type} <> 'private' or ${table.inviteCode} is not null`,
    ),
    check(
      "fantasy_leagues_type_fields_check",
      sql`(${table.type} = 'overall' and ${table.ownerTeamId} is null and ${table.inviteCode} is null) or (${table.type} = 'private' and ${table.ownerTeamId} is not null and ${table.inviteCode} ~ '^[A-HJ-KM-NP-Z2-9]{8}$')`,
    ),
  ],
);

export const fantasyLeagueMembers = pgTable(
  "fantasy_league_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fantasyLeagueId: uuid("fantasy_league_id")
      .notNull()
      .references(() => fantasyLeagues.id, { onDelete: "cascade" }),
    fantasyTeamId: uuid("fantasy_team_id")
      .notNull()
      .references(() => fantasyTeams.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joined_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("fantasy_league_members_league_team_unique").on(
      table.fantasyLeagueId,
      table.fantasyTeamId,
    ),
    index("fantasy_league_members_team_idx").on(table.fantasyTeamId),
  ],
);

export const fantasyLeagueStandings = pgTable(
  "fantasy_league_standings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fantasyLeagueId: uuid("fantasy_league_id")
      .notNull()
      .references(() => fantasyLeagues.id, { onDelete: "cascade" }),
    fantasyTeamId: uuid("fantasy_team_id")
      .notNull()
      .references(() => fantasyTeams.id, { onDelete: "cascade" }),
    throughGameweekId: uuid("through_gameweek_id")
      .notNull()
      .references(() => fantasyGameweeks.id, { onDelete: "cascade" }),
    status: fantasyScoreStatusEnum("status").notNull(),
    rank: integer("rank").notNull(),
    gameweekPoints: integer("gameweek_points").default(0).notNull(),
    totalPoints: integer("total_points").default(0).notNull(),
    transferCount: integer("transfer_count").default(0).notNull(),
    computedAt: timestamp("computed_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("fantasy_league_standings_league_team_unique").on(
      table.fantasyLeagueId,
      table.fantasyTeamId,
    ),
    uniqueIndex("fantasy_league_standings_league_rank_unique").on(
      table.fantasyLeagueId,
      table.rank,
    ),
    index("fantasy_league_standings_team_league_idx").on(
      table.fantasyTeamId,
      table.fantasyLeagueId,
    ),
    index("fantasy_league_standings_gameweek_idx").on(table.throughGameweekId),
    check(
      "fantasy_league_standings_values_check",
      sql`${table.rank} >= 1 and ${table.transferCount} >= 0`,
    ),
  ],
);

export const fantasyLeagueAuditLog = pgTable(
  "fantasy_league_audit_log",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fantasySeasonId: uuid("fantasy_season_id")
      .notNull()
      .references(() => fantasySeasons.id, { onDelete: "cascade" }),
    fantasyLeagueId: uuid("fantasy_league_id").notNull(),
    actorTeamId: uuid("actor_team_id").references(() => fantasyTeams.id, {
      onDelete: "set null",
    }),
    targetTeamId: uuid("target_team_id").references(() => fantasyTeams.id, {
      onDelete: "set null",
    }),
    action: varchar("action", { length: 80 }).notNull(),
    details: jsonb("details").$type<Record<string, unknown>>(),
    ...timestamps,
  },
  (table) => [
    index("fantasy_league_audit_league_created_idx").on(
      table.fantasyLeagueId,
      table.createdAt,
    ),
    index("fantasy_league_audit_actor_created_idx").on(
      table.actorTeamId,
      table.createdAt,
    ),
  ],
);

export const fantasyTierChangeEvents = pgTable(
  "fantasy_tier_change_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fantasySeasonId: uuid("fantasy_season_id")
      .notNull()
      .references(() => fantasySeasons.id),
    effectiveGameweekId: uuid("effective_gameweek_id")
      .notNull()
      .references(() => fantasyGameweeks.id),
    changes: jsonb("changes")
      .$type<Array<{ fantasyPlayerId: string; level: number }>>()
      .notNull(),
    reason: text("reason").notNull(),
    changedBy: text("changed_by").notNull(),
    appliedAt: timestamp("applied_at", { withTimezone: true }),
    sourceAuditId: uuid("source_audit_id"),
    ...timestamps,
  },
  (table) => [
    index("fantasy_tier_events_gameweek_idx").on(table.effectiveGameweekId),
    uniqueIndex("fantasy_tier_events_source_audit_unique").on(
      table.sourceAuditId,
    ),
    check(
      "fantasy_tier_events_changes_check",
      sql`jsonb_typeof(${table.changes}) = 'array' and jsonb_array_length(${table.changes}) > 0`,
    ),
  ],
);

export const fantasyTierReliefs = pgTable(
  "fantasy_tier_reliefs",
  {
    selectionId: uuid("selection_id")
      .primaryKey()
      .references(() => fantasyTeamSelections.id),
    eventId: uuid("event_id")
      .notNull()
      .references(() => fantasyTierChangeEvents.id),
    allowedPlayerIds: uuid("allowed_player_ids").array().notNull(),
    ...timestamps,
  },
  (table) => [
    check(
      "fantasy_tier_relief_size_check",
      sql`cardinality(${table.allowedPlayerIds}) = 0 or cardinality(${table.allowedPlayerIds}) between 6 and 15`,
    ),
  ],
);

export const liveScoreSettings = pgTable(
  "live_score_settings",
  {
    id: smallint("id").primaryKey().default(1),
    enabled: text("enabled").array().notNull(),
    revision: integer("revision").notNull(),
    ...timestamps,
  },
  (table) => [check("live_score_settings_singleton", sql`${table.id} = 1`)],
);

export const liveScoreTeamAliases = pgTable(
  "live_score_team_aliases",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    provider: text("provider").notNull(),
    clubId: uuid("club_id").references(() => clubs.id, {
      onDelete: "cascade",
    }),
    externalTeamId: uuid("external_team_id").references(
      () => thaiFootballExternalTeams.id,
      { onDelete: "cascade" },
    ),
    name: text("name").notNull(),
    normalizedName: text("normalized_name").notNull(),
    providerTeamId: text("provider_team_id"),
    lookupSlug: text("lookup_slug"),
    revision: integer("revision").default(1).notNull(),
    ...timestamps,
  },
  (table) => [
    check(
      "live_score_team_aliases_one_team",
      sql`num_nonnulls(${table.clubId}, ${table.externalTeamId}) = 1`,
    ),
    check(
      "live_score_team_aliases_name_check",
      sql`length(btrim(${table.name})) between 1 and 160 and length(btrim(${table.normalizedName})) between 1 and 160`,
    ),
    check(
      "live_score_team_aliases_id_check",
      sql`${table.providerTeamId} is null or ${table.providerTeamId} ~ '^[A-Za-z0-9_-]{1,80}$'`,
    ),
    check(
      "live_score_team_aliases_lookup_check",
      sql`${table.lookupSlug} is null or (${table.provider} = 'sportscore' and ${table.lookupSlug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(${table.lookupSlug}) <= 120)`,
    ),
    check("live_score_team_aliases_revision_check", sql`${table.revision} > 0`),
    uniqueIndex("live_score_team_aliases_provider_name_unique").on(
      table.provider,
      table.normalizedName,
    ),
    uniqueIndex("live_score_team_aliases_provider_team_unique").on(
      table.provider,
      table.providerTeamId,
    ),
    index("live_score_team_aliases_club_idx").on(table.clubId),
    index("live_score_team_aliases_external_team_idx").on(table.externalTeamId),
  ],
);

export const fantasyAdminAuditLog = pgTable(
  "fantasy_admin_audit_log",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    action: varchar("action", { length: 120 }).notNull(),
    entityType: varchar("entity_type", { length: 80 }).notNull(),
    entityId: uuid("entity_id"),
    reason: text("reason"),
    changedBy: text("changed_by").notNull(),
    before: jsonb("before").$type<Record<string, unknown>>(),
    after: jsonb("after").$type<Record<string, unknown>>(),
    ...timestamps,
  },
  (table) => [
    index("fantasy_admin_audit_entity_idx").on(
      table.entityType,
      table.entityId,
      table.createdAt,
    ),
  ],
);
