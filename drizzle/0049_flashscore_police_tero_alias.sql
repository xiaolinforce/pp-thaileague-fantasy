-- Flashscore uses this label for Police Tero FC in the confirmed T2 fixture.
INSERT INTO "live_score_team_aliases" (
  "provider", "external_team_id", "name", "normalized_name"
)
VALUES ('flashscore', (
  SELECT "id"
  FROM "thai_football_external_teams"
  WHERE "kind" = 'club'
    AND "country_code" = 'th'
    AND "name_en" = 'Police Tero FC'
), 'Police Tero', 'police-tero');
