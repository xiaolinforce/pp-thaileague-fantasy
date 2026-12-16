-- These labels refer to Borneo FC Samarinda in the verified Shopee Cup fixture.
INSERT INTO "live_score_team_aliases" (
  "provider", "external_team_id", "name", "normalized_name", "provider_team_id", "lookup_slug"
)
SELECT seed.provider, (
  SELECT "id"
  FROM "thai_football_external_teams"
  WHERE "kind" = 'club'
    AND "country_code" = 'id'
    AND "name_en" = 'Borneo FC Samarinda'
), seed.name, seed.normalized_name, seed.provider_team_id, seed.lookup_slug
FROM (VALUES
  ('sportscore', 'Borneo FC', 'borneo-fc', NULL, 'borneo-fc'),
  ('thscore', 'ปูซามาเนีย บอร์เนียว เอฟซี', 'ปูซามาเนียบอร์เนียว', '24170', NULL),
  ('flashscore', 'Borneo', 'borneo', NULL, NULL)
) AS seed(provider, name, normalized_name, provider_team_id, lookup_slug);
