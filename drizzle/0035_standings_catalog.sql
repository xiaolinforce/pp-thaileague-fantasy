CREATE TABLE "standings_competitions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(64) NOT NULL,
	"name_th" text NOT NULL,
	"name_en" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "standings_competitions_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "standings_seasons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"competition_id" uuid NOT NULL,
	"slug" varchar(64) NOT NULL,
	"label" varchar(40) NOT NULL,
	"is_current" boolean DEFAULT false NOT NULL,
	"is_published" boolean DEFAULT false NOT NULL,
	"snapshot" jsonb,
	"source_url" text,
	"snapshot_updated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "standings_seasons_current_published_check" CHECK (not "standings_seasons"."is_current" or "standings_seasons"."is_published"),
	CONSTRAINT "standings_seasons_snapshot_metadata_check" CHECK (("standings_seasons"."snapshot" is null and "standings_seasons"."source_url" is null and "standings_seasons"."snapshot_updated_at" is null)
        or ("standings_seasons"."snapshot" is not null and "standings_seasons"."source_url" is not null and "standings_seasons"."snapshot_updated_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "standings_seasons" ADD CONSTRAINT "standings_seasons_competition_id_standings_competitions_id_fk" FOREIGN KEY ("competition_id") REFERENCES "public"."standings_competitions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "standings_seasons_competition_slug_unique" ON "standings_seasons" USING btree ("competition_id","slug");--> statement-breakpoint
CREATE UNIQUE INDEX "standings_seasons_current_unique" ON "standings_seasons" USING btree ("competition_id") WHERE "standings_seasons"."is_current";
--> statement-breakpoint
WITH competition AS (
	INSERT INTO "standings_competitions" ("slug", "name_th", "name_en")
	VALUES ('thai-league-1', 'ไทยลีก 1', 'Thai League 1')
	RETURNING "id"
)
INSERT INTO "standings_seasons" ("competition_id", "slug", "label", "is_current", "is_published")
SELECT "id", '2026-27', '2026/27', true, true FROM competition;
