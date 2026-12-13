CREATE TABLE "thai_football_external_teams" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "thai_football_team_kind" NOT NULL,
	"country_code" varchar(6) NOT NULL,
	"name_th" text,
	"name_en" text,
	"short_name_th" text,
	"short_name_en" text,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "thai_football_external_teams_name_check" CHECK (num_nonnulls(nullif(btrim("thai_football_external_teams"."name_th"), ''), nullif(btrim("thai_football_external_teams"."name_en"), '')) > 0)
);
--> statement-breakpoint
ALTER TABLE "thai_football_matches" ADD COLUMN "home_external_team_id" uuid;--> statement-breakpoint
ALTER TABLE "thai_football_matches" ADD COLUMN "away_external_team_id" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "thai_football_external_teams_name_th_unique" ON "thai_football_external_teams" USING btree ("kind","country_code",lower(btrim("name_th")));--> statement-breakpoint
CREATE UNIQUE INDEX "thai_football_external_teams_name_en_unique" ON "thai_football_external_teams" USING btree ("kind","country_code",lower(btrim("name_en")));--> statement-breakpoint
ALTER TABLE "thai_football_matches" ADD CONSTRAINT "thai_football_matches_home_external_team_id_thai_football_external_teams_id_fk" FOREIGN KEY ("home_external_team_id") REFERENCES "public"."thai_football_external_teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "thai_football_matches" ADD CONSTRAINT "thai_football_matches_away_external_team_id_thai_football_external_teams_id_fk" FOREIGN KEY ("away_external_team_id") REFERENCES "public"."thai_football_external_teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "thai_football_matches" ADD CONSTRAINT "thai_football_matches_external_teams_check" CHECK (num_nonnulls("thai_football_matches"."home_club_id", "thai_football_matches"."home_external_team_id") <= 1
          and num_nonnulls("thai_football_matches"."away_club_id", "thai_football_matches"."away_external_team_id") <= 1
          and ("thai_football_matches"."home_external_team_id" is null or "thai_football_matches"."away_external_team_id" is null
            or "thai_football_matches"."home_external_team_id" <> "thai_football_matches"."away_external_team_id"));