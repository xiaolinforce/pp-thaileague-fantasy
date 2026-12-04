ALTER TABLE "standings_seasons" ADD COLUMN "is_featured" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "standings_seasons_one_featured" ON "standings_seasons" USING btree ("is_featured") WHERE "standings_seasons"."is_featured";--> statement-breakpoint
ALTER TABLE "standings_seasons" ADD CONSTRAINT "standings_seasons_featured_published_check" CHECK (not "standings_seasons"."is_featured" or "standings_seasons"."is_published");
--> statement-breakpoint
LOCK TABLE "competition_seasons", "competition_standings" IN SHARE MODE;
--> statement-breakpoint
-- Copy the fixture-backed Thai League 1 table into the same catalog used by
-- imported tables. Future fixture links come from the saved table settings.
WITH targets AS (
  SELECT catalog.id, source.id AS fixture_season_id,
    source.standings_zones, source.continental_places, source.relegation_places
  FROM standings_seasons catalog
  JOIN standings_competitions competition ON competition.id = catalog.competition_id
  JOIN competition_seasons source ON source.external_id = '224'
  WHERE competition.slug = 'thai-league-1' AND catalog.slug = '2026-27'
    AND catalog.snapshot IS NULL
), archived AS (
  SELECT target.*, ranks.rows, ranks.position_count, ranks.through_matchweek
  FROM targets target
  CROSS JOIN LATERAL (
    SELECT coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'id', entry.id,
      'entryId', entry.id,
      'name', jsonb_build_object(
        'th', coalesce(nullif(entry.display_name_th, ''), nullif(entry.display_name_en, ''), club.name_en),
        'en', coalesce(nullif(entry.display_name_en, ''), nullif(entry.display_name_th, ''), club.name_en)
      ),
      'abbreviation', coalesce(nullif(entry.abbreviation, ''), nullif(club.abbreviation, '')),
      'played', standing.played,
      'won', standing.won,
      'drawn', standing.drawn,
      'lost', standing.lost,
      'goalsFor', standing.goals_for,
      'goalsAgainst', standing.goals_against,
      'points', standing.points
    )) ORDER BY standing.position), '[]'::jsonb) AS rows,
    coalesce(max(standing.position), 0) AS position_count,
    max(standing.through_matchweek) AS through_matchweek
    FROM competition_standings standing
    JOIN competition_entries entry ON entry.id = standing.competition_entry_id
    JOIN clubs club ON club.id = entry.club_id
    WHERE standing.competition_season_id = target.fixture_season_id
  ) ranks
)
UPDATE standings_seasons catalog
SET snapshot = jsonb_build_object('groups', jsonb_build_array(jsonb_build_object(
  'id', 'table',
  'name', NULL::text,
  'fixtureSeasonId', archived.fixture_season_id,
  'throughMatchweek', archived.through_matchweek,
  'rows', archived.rows,
  'zones', coalesce(archived.standings_zones, CASE
    WHEN archived.continental_places + archived.relegation_places > archived.position_count THEN '[]'::jsonb
    ELSE
      CASE WHEN archived.continental_places > 0 THEN jsonb_build_array(jsonb_build_object(
        'positions', ARRAY(SELECT generate_series(1, archived.continental_places)),
        'labelTh', 'พื้นที่โควตาบอลทวีป',
        'labelEn', 'Continental qualification zone',
        'color', 'green'
      )) ELSE '[]'::jsonb END
      ||
      CASE WHEN archived.relegation_places > 0 THEN jsonb_build_array(jsonb_build_object(
        'positions', ARRAY(SELECT generate_series(archived.position_count - archived.relegation_places + 1, archived.position_count)),
        'labelTh', 'โซนตกชั้น',
        'labelEn', 'Relegation zone',
        'color', 'red'
      )) ELSE '[]'::jsonb END
  END)
))), snapshot_revision = gen_random_uuid()
FROM archived WHERE catalog.id = archived.id;
--> statement-breakpoint
UPDATE standings_seasons catalog
SET is_featured = true
FROM standings_competitions competition
WHERE competition.id = catalog.competition_id
  AND competition.slug = 'thai-league-1'
  AND catalog.slug = '2026-27'
  AND catalog.is_published;
