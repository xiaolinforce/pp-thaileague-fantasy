ALTER TABLE "competition_seasons" ADD COLUMN "continental_places" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "competition_seasons" ADD COLUMN "relegation_places" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "competition_seasons" ADD CONSTRAINT "competition_seasons_standings_places_check" CHECK ("competition_seasons"."continental_places" >= 0 AND "competition_seasons"."relegation_places" >= 0);--> statement-breakpoint
-- Initial league-table zones for Thai League 1 2026/27 (tournament 224).
UPDATE "competition_seasons"
SET "continental_places" = 3, "relegation_places" = 3
WHERE "source_name" = 'Thai League official API' AND "external_id" = '224';
