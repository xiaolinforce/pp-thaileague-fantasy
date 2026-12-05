import "server-only";

import { createHash } from "node:crypto";
import { and, eq, ne } from "drizzle-orm";
import {
  deadlineReminderCampaigns,
  fantasyAdminAuditLog,
  fantasyGameweeks,
  fantasyPlayerMatchStats,
  fantasySeasons,
  fixtures,
} from "@/db/schema";
import { isPublicHttpUrl } from "@/lib/http-url";
import {
  planFixtureSchedule,
  type FixtureScheduleStatus,
} from "./fixture-schedule";
import { FANTASY_SEASON_SLUG } from "./provisioning";
import { lockFantasySeason, type FantasyTransaction } from "./season-lock";

export type FixtureScheduleInput = {
  status: string;
  date: string;
  time: string;
  reason: string;
  sourceUrl: string;
};

const messages = {
  missing_fixture: {
    th: "ไม่พบคู่แข่งขันในฤดูกาล Fantasy ปัจจุบัน",
    en: "This fixture was not found in the current Fantasy season.",
  },
  fixture_started: {
    th: "แก้วันเวลาได้เฉพาะคู่ที่ยังไม่เริ่มแข่งและยังไม่มีผลหรือสถิติ",
    en: "Only fixtures that have yet to start and have no result or stats can be rescheduled.",
  },
  invalid_status: {
    th: "กรุณาเลือกสถานะการแข่งขัน",
    en: "Choose a fixture status.",
  },
  invalid_kickoff: {
    th: "กรุณากรอกวันและเวลาแข่งที่ยังมาไม่ถึงตามเวลาไทย หรือเลือกสถานะที่ยังไม่มีกำหนดแข่ง",
    en: "Enter a future kickoff in Thailand time, or choose a status without a confirmed kickoff.",
  },
  invalid_reason: {
    th: "กรุณาระบุเหตุผลในการแก้ไขไม่เกิน 500 ตัวอักษร",
    en: "Enter a reason for the edit of up to 500 characters.",
  },
  invalid_source: {
    th: "กรุณาตรวจสอบลิงก์ประกาศ ต้องเป็นลิงก์ HTTP หรือ HTTPS",
    en: "Check the announcement link. It must be an HTTP or HTTPS URL.",
  },
  unchanged: {
    th: "ยังไม่มีการเปลี่ยนแปลงวันเวลาแข่งหรือสถานะ",
    en: "The kickoff and fixture status are unchanged.",
  },
  no_first_kickoff: {
    th: "Gameweek นี้จะไม่มีนัดที่ยืนยันวันเวลาแข่ง จึงคำนวณ Deadline ไม่ได้ กรุณายืนยันวันเวลาของนัดอื่นใน Gameweek นี้ก่อน",
    en: "This Gameweek would have no confirmed kickoff to calculate its deadline. Confirm another kickoff in this Gameweek first.",
  },
  deadline_would_close: {
    th: "วันเวลานี้จะทำให้ Deadline ใหม่ผ่านไปแล้ว กรุณาตรวจเวลาแข่งและ Deadline ของ Gameweek",
    en: "The proposed deadline would already have passed. Review the kickoff and the Gameweek deadline.",
  },
  stale_preview: {
    th: "ข้อมูลโปรแกรมหรือ Deadline เปลี่ยนหลังจากตรวจสอบ กรุณาตรวจการเปลี่ยนแปลงอีกครั้งก่อนบันทึก",
    en: "The schedule or deadline changed after previewing. Review the changes again before saving.",
  },
};

export class FixtureScheduleError extends Error {
  readonly localized: { th: string; en: string };

  constructor(code: keyof typeof messages) {
    super(messages[code].en);
    this.localized = messages[code];
  }
}

function parseInput(input: FixtureScheduleInput): {
  status: FixtureScheduleStatus;
  kickoffAt: Date | null;
  reason: string;
  sourceUrl: string | null;
} {
  const { status, date, time, reason, sourceUrl } = input ?? {};
  if (status !== "scheduled" && status !== "time_tbc" && status !== "postponed")
    throw new FixtureScheduleError("invalid_status");
  if (
    typeof reason !== "string" ||
    reason.length > 500 ||
    reason.includes("\u0000") ||
    !reason.trim()
  )
    throw new FixtureScheduleError("invalid_reason");
  if (
    typeof sourceUrl !== "string" ||
    sourceUrl.length > 2048 ||
    sourceUrl.includes("\u0000") ||
    (sourceUrl.trim() && !isPublicHttpUrl(sourceUrl.trim()))
  )
    throw new FixtureScheduleError("invalid_source");

  let kickoffAt: Date | null = null;
  if (status === "scheduled") {
    if (
      typeof date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      date.startsWith("0000") ||
      typeof time !== "string" ||
      !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)
    )
      throw new FixtureScheduleError("invalid_kickoff");
    const calendarDate = new Date(`${date}T00:00:00Z`);
    if (
      !Number.isFinite(calendarDate.getTime()) ||
      calendarDate.toISOString().slice(0, 10) !== date
    )
      throw new FixtureScheduleError("invalid_kickoff");
    kickoffAt = new Date(`${date}T${time}:00+07:00`);
  } else if (date !== "" || time !== "") {
    throw new FixtureScheduleError("invalid_kickoff");
  }

  return {
    status,
    kickoffAt,
    reason: reason.trim(),
    sourceUrl: sourceUrl.trim() || null,
  };
}

async function inspectSchedule(
  tx: FantasyTransaction,
  fixtureId: string,
  input: FixtureScheduleInput,
  mode: "share" | "update",
) {
  if (
    typeof fixtureId !== "string" ||
    !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(fixtureId)
  )
    throw new FixtureScheduleError("missing_fixture");
  const draft = parseInput(input);
  const [target] = await tx
    .select({ seasonId: fantasySeasons.id, matchweek: fixtures.matchweek })
    .from(fixtures)
    .innerJoin(
      fantasySeasons,
      eq(fantasySeasons.competitionSeasonId, fixtures.competitionSeasonId),
    )
    .where(
      and(
        eq(fixtures.id, fixtureId),
        eq(fantasySeasons.slug, FANTASY_SEASON_SLUG),
      ),
    );
  if (!target) throw new FixtureScheduleError("missing_fixture");

  const season = await lockFantasySeason(tx, target.seasonId, mode);
  // Campaign creation also locks this row before snapshotting its deadline.
  const [week] = await tx
    .select({
      id: fantasyGameweeks.id,
      status: fantasyGameweeks.status,
      deadlineAt: fantasyGameweeks.deadlineAt,
    })
    .from(fantasyGameweeks)
    .where(
      and(
        eq(fantasyGameweeks.fantasySeasonId, season.id),
        eq(fantasyGameweeks.number, target.matchweek),
      ),
    )
    .for(mode);
  if (!week) throw new FixtureScheduleError("missing_fixture");

  const [matches, [stat]] = await Promise.all([
    tx
      .select({
        id: fixtures.id,
        kickoffAt: fixtures.kickoffAt,
        status: fixtures.status,
        homeScore: fixtures.homeScore,
        awayScore: fixtures.awayScore,
        homePenaltyScore: fixtures.homePenaltyScore,
        awayPenaltyScore: fixtures.awayPenaltyScore,
      })
      .from(fixtures)
      .where(
        and(
          eq(fixtures.competitionSeasonId, season.competitionSeasonId),
          eq(fixtures.matchweek, target.matchweek),
        ),
      ),
    tx
      .select({ id: fantasyPlayerMatchStats.id })
      .from(fantasyPlayerMatchStats)
      .where(eq(fantasyPlayerMatchStats.fixtureId, fixtureId))
      .limit(1),
  ]);
  const fixture = matches.find((match) => match.id === fixtureId);
  if (!fixture) throw new FixtureScheduleError("missing_fixture");
  if (
    stat ||
    fixture.homePenaltyScore !== null ||
    fixture.awayPenaltyScore !== null
  )
    throw new FixtureScheduleError("fixture_started");

  const plan = planFixtureSchedule({
    fixtures: matches,
    fixtureId,
    kickoffAt: draft.kickoffAt,
    status: draft.status,
    gameweekStatus: week.status,
    deadlineAt: week.deadlineAt,
    now: new Date(),
  });
  if (!plan.ok) throw new FixtureScheduleError(plan.code);

  const [campaign] =
    plan.deadlineEffect === "changed"
      ? await tx
          .select({ id: deadlineReminderCampaigns.id })
          .from(deadlineReminderCampaigns)
          .where(
            and(
              eq(deadlineReminderCampaigns.fantasyGameweekId, week.id),
              ne(deadlineReminderCampaigns.deadlineAtSnapshot, plan.deadlineAt),
            ),
          )
          .limit(1)
      : [];
  const changes = {
    before: {
      kickoffAt: fixture.kickoffAt?.toISOString() ?? null,
      status: fixture.status,
      deadlineAt: week.deadlineAt.toISOString(),
    },
    after: {
      kickoffAt: draft.kickoffAt?.toISOString() ?? null,
      status: draft.status,
      deadlineAt: plan.deadlineAt.toISOString(),
    },
    deadlineEffect: plan.deadlineEffect,
    hasReminderCampaign: Boolean(campaign),
  };
  const revision = createHash("sha256")
    .update(
      JSON.stringify({
        fixtureId,
        weekId: week.id,
        weekStatus: week.status,
        draft,
        changes,
      }),
    )
    .digest("hex");
  return { week, draft, plan, preview: { ...changes, revision } };
}

export async function previewFixtureSchedule(
  tx: FantasyTransaction,
  fixtureId: string,
  input: FixtureScheduleInput,
) {
  const { preview } = await inspectSchedule(tx, fixtureId, input, "share");
  return preview;
}

export async function saveFixtureSchedule(
  tx: FantasyTransaction,
  fixtureId: string,
  input: FixtureScheduleInput,
  revision: string,
  actor: string,
) {
  const { week, draft, plan, preview } = await inspectSchedule(
    tx,
    fixtureId,
    input,
    "update",
  );
  if (revision !== preview.revision)
    throw new FixtureScheduleError("stale_preview");

  const updatedAt = new Date();
  await tx
    .update(fixtures)
    .set({ kickoffAt: draft.kickoffAt, status: draft.status, updatedAt })
    .where(eq(fixtures.id, fixtureId));
  const entries: Array<typeof fantasyAdminAuditLog.$inferInsert> = [
    {
      action: "correct_fixture_schedule",
      entityType: "fixture",
      entityId: fixtureId,
      changedBy: actor,
      reason: draft.reason,
      before: {
        kickoffAt: preview.before.kickoffAt,
        status: preview.before.status,
      },
      after: {
        kickoffAt: preview.after.kickoffAt,
        status: preview.after.status,
        sourceUrl: draft.sourceUrl,
      },
    },
  ];
  if (plan.deadlineEffect === "changed") {
    await tx
      .update(fantasyGameweeks)
      .set({ deadlineAt: plan.deadlineAt, updatedAt })
      .where(eq(fantasyGameweeks.id, week.id));
    entries.push({
      action: "reschedule_gameweek_deadline",
      entityType: "fantasy_gameweek",
      entityId: week.id,
      changedBy: actor,
      reason: draft.reason,
      before: { deadlineAt: preview.before.deadlineAt },
      after: { deadlineAt: preview.after.deadlineAt },
    });
  }
  await tx.insert(fantasyAdminAuditLog).values(entries);
}
