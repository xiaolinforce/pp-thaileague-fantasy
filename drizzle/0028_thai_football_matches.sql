CREATE TYPE "public"."thai_football_team_kind" AS ENUM('club', 'national');--> statement-breakpoint
CREATE TABLE "thai_football_matches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"match_date" date NOT NULL,
	"kickoff_time" varchar(5),
	"status" "fixture_status" DEFAULT 'scheduled' NOT NULL,
	"competition" text NOT NULL,
	"competition_en" text,
	"round" text,
	"round_en" text,
	"venue" text,
	"venue_en" text,
	"home_name" text,
	"home_name_en" text,
	"home_kind" "thai_football_team_kind" NOT NULL,
	"home_country_code" varchar(6) NOT NULL,
	"home_club_id" uuid,
	"away_name" text,
	"away_name_en" text,
	"away_kind" "thai_football_team_kind" NOT NULL,
	"away_country_code" varchar(6) NOT NULL,
	"away_club_id" uuid,
	"home_score" smallint,
	"away_score" smallint,
	"home_penalties" smallint,
	"away_penalties" smallint,
	"source_url" text,
	"source_key" text,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "thai_football_matches_home_team_check" CHECK (num_nonnulls("thai_football_matches"."home_name", "thai_football_matches"."home_name_en", "thai_football_matches"."home_club_id") > 0
          and ("thai_football_matches"."home_club_id" is null or ("thai_football_matches"."home_kind" = 'club' and "thai_football_matches"."home_country_code" = 'th'))),
	CONSTRAINT "thai_football_matches_away_team_check" CHECK (num_nonnulls("thai_football_matches"."away_name", "thai_football_matches"."away_name_en", "thai_football_matches"."away_club_id") > 0
          and ("thai_football_matches"."away_club_id" is null or ("thai_football_matches"."away_kind" = 'club' and "thai_football_matches"."away_country_code" = 'th'))),
	CONSTRAINT "thai_football_matches_score_check" CHECK (case when "thai_football_matches"."status" = 'finished' then
            "thai_football_matches"."home_score" is not null and "thai_football_matches"."away_score" is not null
            and "thai_football_matches"."home_score" >= 0 and "thai_football_matches"."away_score" >= 0
            and (num_nonnulls("thai_football_matches"."home_penalties", "thai_football_matches"."away_penalties") = 0
              or (num_nonnulls("thai_football_matches"."home_penalties", "thai_football_matches"."away_penalties") = 2
                and "thai_football_matches"."home_score" = "thai_football_matches"."away_score"
                and "thai_football_matches"."home_penalties" >= 0 and "thai_football_matches"."away_penalties" >= 0
                and "thai_football_matches"."home_penalties" <> "thai_football_matches"."away_penalties"))
          else num_nonnulls("thai_football_matches"."home_score", "thai_football_matches"."away_score", "thai_football_matches"."home_penalties", "thai_football_matches"."away_penalties") = 0 end)
);
--> statement-breakpoint
ALTER TABLE "thai_football_matches" ADD CONSTRAINT "thai_football_matches_home_club_id_clubs_id_fk" FOREIGN KEY ("home_club_id") REFERENCES "public"."clubs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "thai_football_matches" ADD CONSTRAINT "thai_football_matches_away_club_id_clubs_id_fk" FOREIGN KEY ("away_club_id") REFERENCES "public"."clubs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "thai_football_matches_date_idx" ON "thai_football_matches" USING btree ("match_date","kickoff_time");--> statement-breakpoint
CREATE UNIQUE INDEX "thai_football_matches_source_key_unique" ON "thai_football_matches" USING btree ("source_key");