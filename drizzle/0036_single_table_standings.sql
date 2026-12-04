ALTER TABLE "standings_seasons" DROP CONSTRAINT "standings_seasons_snapshot_metadata_check";--> statement-breakpoint
ALTER TABLE "standings_seasons" ADD COLUMN "snapshot_revision" uuid;--> statement-breakpoint
UPDATE "standings_seasons"
SET "snapshot_revision" = gen_random_uuid()
WHERE "snapshot" IS NOT NULL;
--> statement-breakpoint
UPDATE "standings_seasons" AS season
SET "updated_at" = COALESCE(
  (
    SELECT MAX(audit."created_at")
    FROM "fantasy_admin_audit_log" AS audit
    WHERE audit."entity_type" = 'standings_season'
      AND audit."entity_id" = season."id"
      AND audit."action" IN ('create_standings_season', 'update_standings_season')
  ),
  season."created_at"
)
WHERE season."snapshot_updated_at" IS NOT NULL;
--> statement-breakpoint
UPDATE "fantasy_admin_audit_log"
SET "before" = "before" - 'sourceUrl', "after" = "after" - 'sourceUrl'
WHERE "entity_type" = 'standings_season'
  AND "action" = 'import_standings_snapshot'
  AND ("before" ? 'sourceUrl' OR "after" ? 'sourceUrl');
--> statement-breakpoint
ALTER TABLE "standings_seasons" DROP COLUMN "source_url";--> statement-breakpoint
ALTER TABLE "standings_seasons" DROP COLUMN "snapshot_updated_at";--> statement-breakpoint
ALTER TABLE "standings_seasons" ADD CONSTRAINT "standings_seasons_snapshot_revision_check" CHECK (("standings_seasons"."snapshot" is null) = ("standings_seasons"."snapshot_revision" is null));--> statement-breakpoint
ALTER TABLE "standings_seasons" ADD CONSTRAINT "standings_seasons_single_table_check" CHECK ("standings_seasons"."snapshot" is null or jsonb_array_length("standings_seasons"."snapshot"->'groups') is not distinct from 1);
