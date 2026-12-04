-- The older import paths copied match metadata into audit and provenance JSON.
-- Remove the attendance fields and the observed report line without changing
-- the rest of each report, fixture snapshot or player record.
CREATE FUNCTION pg_temp.strip_match_attendance(payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE STRICT
AS $function$
BEGIN
  IF payload::text !~ '"(attendance|attendance_number)"[[:space:]]*:|Audiences:[[:blank:]]*[0-9]' THEN
    RETURN payload;
  END IF;

  CASE jsonb_typeof(payload)
    WHEN 'object' THEN
      RETURN (
        SELECT coalesce(jsonb_object_agg(key, pg_temp.strip_match_attendance(value)), '{}'::jsonb)
        FROM jsonb_each(payload)
        WHERE key NOT IN ('attendance', 'attendance_number')
      );
    WHEN 'array' THEN
      RETURN (
        SELECT coalesce(jsonb_agg(pg_temp.strip_match_attendance(value) ORDER BY position), '[]'::jsonb)
        FROM jsonb_array_elements(payload) WITH ORDINALITY AS item(value, position)
      );
    WHEN 'string' THEN
      RETURN to_jsonb(regexp_replace(
        payload #>> '{}',
        $line$(?n)^[[:blank:]]*[|]?[[:blank:]]*Audiences:[[:blank:]]*[0-9][0-9,]*[[:blank:]]*(\r?\n|$)$line$,
        '',
        'g'
      ));
    ELSE
      RETURN payload;
  END CASE;
END;
$function$;--> statement-breakpoint
UPDATE "fantasy_admin_audit_log"
SET "before" = pg_temp.strip_match_attendance("before"),
    "after" = pg_temp.strip_match_attendance("after")
WHERE "before"::text ~ '"(attendance|attendance_number)"[[:space:]]*:|Audiences:[[:blank:]]*[0-9]'
   OR "after"::text ~ '"(attendance|attendance_number)"[[:space:]]*:|Audiences:[[:blank:]]*[0-9]';--> statement-breakpoint
UPDATE "fantasy_player_match_stats"
SET "source_payload" = pg_temp.strip_match_attendance("source_payload")
WHERE "source_payload"::text ~ '"(attendance|attendance_number)"[[:space:]]*:|Audiences:[[:blank:]]*[0-9]';--> statement-breakpoint
DROP FUNCTION pg_temp.strip_match_attendance(jsonb);--> statement-breakpoint
ALTER TABLE "fixtures" DROP CONSTRAINT "fixtures_attendance_nonnegative_check";--> statement-breakpoint
ALTER TABLE "fixtures" DROP COLUMN "attendance";
