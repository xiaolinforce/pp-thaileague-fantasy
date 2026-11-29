ALTER TABLE "thai_football_matches" DROP CONSTRAINT "thai_football_matches_score_check";--> statement-breakpoint
ALTER TABLE "thai_football_matches" ADD CONSTRAINT "thai_football_matches_score_check" CHECK (case when "thai_football_matches"."status" = 'finished' then
            "thai_football_matches"."home_score" is not null and "thai_football_matches"."away_score" is not null
            and "thai_football_matches"."home_score" >= 0 and "thai_football_matches"."away_score" >= 0
            and (num_nonnulls("thai_football_matches"."home_penalties", "thai_football_matches"."away_penalties") = 0
              or (num_nonnulls("thai_football_matches"."home_penalties", "thai_football_matches"."away_penalties") = 2
                and "thai_football_matches"."home_penalties" >= 0 and "thai_football_matches"."away_penalties" >= 0
                and "thai_football_matches"."home_penalties" <> "thai_football_matches"."away_penalties"))
          else num_nonnulls("thai_football_matches"."home_score", "thai_football_matches"."away_score", "thai_football_matches"."home_penalties", "thai_football_matches"."away_penalties") = 0 end);