import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { getTableColumns, inArray, or, sql, type SQL } from "drizzle-orm";
import {
  getThaiFootballExternalTeamOptions,
  getThaiLeagueClubOptions,
} from "@/data/thai-football";
import {
  fantasyAdminAuditLog,
  thaiFootballExternalTeams,
  thaiFootballMatches,
} from "@/db/schema";
import type { transactionDb } from "@/db/transaction";
import {
  parseThaiFootballImport,
  planThaiFootballImport,
  thaiFootballImportFields,
  thaiFootballImportMessages,
  type ImportPreviewRow,
  type ParsedImportRow,
  type ThaiFootballImportPlan,
} from "@/lib/thai-football-import";

type ImportTransaction = Parameters<
  Parameters<typeof transactionDb.transaction>[0]
>[0];
type Match = typeof thaiFootballMatches.$inferSelect;
type Failure = { ok: false; error: string };

function lookupDate(value: unknown) {
  if (typeof value !== "string") return null;
  const date = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith("0000")) return null;
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === date
    ? date
    : null;
}

async function loadComparableMatches(
  tx: ImportTransaction,
  rows: ParsedImportRow[],
) {
  const ids = new Set<string>();
  const keys = new Set<string>();
  const dates = new Set<string>();
  for (const row of rows) {
    if (row.matchId) ids.add(row.matchId);
    if (row.sourceKey) keys.add(row.sourceKey);
    const date = lookupDate(row.fields.matchDate);
    if (date) dates.add(date);
  }

  const references: SQL[] = [];
  if (ids.size) references.push(inArray(thaiFootballMatches.id, [...ids]));
  if (keys.size)
    references.push(inArray(thaiFootballMatches.sourceKey, [...keys]));

  const conditions: SQL[] = [];
  if (dates.size)
    conditions.push(inArray(thaiFootballMatches.matchDate, [...dates]));
  if (references.length) {
    // Partial updates may omit the date. Include all matches on referenced dates.
    const targetDates = tx
      .select({ date: thaiFootballMatches.matchDate })
      .from(thaiFootballMatches)
      .where(or(...references));
    conditions.push(inArray(thaiFootballMatches.matchDate, targetDates));
  }
  if (!conditions.length) return [];
  return tx
    .select()
    .from(thaiFootballMatches)
    .where(or(...conditions))
    .orderBy(thaiFootballMatches.id);
}

async function makePlan(
  tx: ImportTransaction,
  input: Extract<
    ReturnType<typeof parseThaiFootballImport>,
    { ok: true }
  >["input"],
) {
  const [existing, clubs, externalTeams] = await Promise.all([
    loadComparableMatches(tx, input.rows),
    getThaiLeagueClubOptions(tx),
    getThaiFootballExternalTeamOptions(tx),
  ]);
  return planThaiFootballImport(input, existing, clubs, externalTeams);
}

function previewToken(json: string, plan: ThaiFootballImportPlan) {
  if (!plan.writes.length || plan.rows.some((row) => row.kind === "issue"))
    return null;
  return createHash("sha256")
    .update(
      JSON.stringify({
        json,
        rows: plan.rows,
        externalTeamRevisions: plan.externalTeamRevisions,
        writes: plan.writes.map(({ before, values }) => ({
          id: before?.id,
          revision: before?.revision,
          values,
        })),
      }),
    )
    .digest("hex");
}

export async function previewThaiFootballImportInTransaction(
  tx: ImportTransaction,
  json: string,
): Promise<
  | { ok: true; preview: { token: string | null; rows: ImportPreviewRow[] } }
  | Failure
> {
  const parsed = parseThaiFootballImport(json);
  if (!parsed.ok) return parsed;
  const plan = await makePlan(tx, parsed.input);
  return {
    ok: true,
    preview: { token: previewToken(json, plan), rows: plan.rows },
  };
}

async function updateMatches(tx: ImportTransaction, matches: Match[]) {
  if (!matches.length) return;
  const columns = getTableColumns(thaiFootballMatches);
  const fields = [
    "id",
    ...thaiFootballImportFields,
    "revision",
    "updatedAt",
  ] as const;
  const payload = matches.map((match) =>
    Object.fromEntries(
      fields.map((field) => [columns[field].name, match[field]]),
    ),
  );
  const assignments = fields.slice(1).map((field) => {
    const column = sql.identifier(columns[field].name);
    return sql`${column} = input.${column}`;
  });
  const updated = await tx.execute<{ id: string }>(sql`
    update ${thaiFootballMatches} as m
    set ${sql.join(assignments, sql`, `)}
    from jsonb_populate_recordset(
      null::thai_football_matches,
      ${JSON.stringify(payload)}::jsonb
    ) as input
    where m.id = input.id
    returning m.id
  `);
  if (updated.rows.length !== matches.length)
    throw new Error(
      "Thai football bulk update did not save every planned row.",
    );
}

export async function applyThaiFootballImportInTransaction(
  tx: ImportTransaction,
  json: string,
  token: string,
  auditActor: string,
): Promise<
  { ok: true; created: number; updated: number; duplicates: number } | Failure
> {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token))
    return { ok: false, error: thaiFootballImportMessages.stale };
  const parsed = parseThaiFootballImport(json);
  if (!parsed.ok) return parsed;

  // Serialize bulk imports with ordinary editors, including SELECT FOR UPDATE.
  await tx.execute(sql`set local lock_timeout = '5s'`);
  await tx.execute(sql`lock table ${thaiFootballMatches} in exclusive mode`);
  await tx.execute(sql`lock table ${thaiFootballExternalTeams} in share mode`);
  const plan = await makePlan(tx, parsed.input);
  if (previewToken(json, plan) !== token)
    return { ok: false, error: thaiFootballImportMessages.stale };

  const now = new Date();
  const newMatches = [];
  const edits: { before: Match; after: Match }[] = [];
  for (const { before, values } of plan.writes) {
    if (before) {
      edits.push({
        before,
        after: {
          ...before,
          ...values,
          updatedAt: now,
          revision: before.revision + 1,
        },
      });
    } else {
      newMatches.push(values);
    }
  }
  const created = newMatches.length
    ? await tx.insert(thaiFootballMatches).values(newMatches).returning()
    : [];
  await updateMatches(
    tx,
    edits.map(({ after }) => after),
  );

  const reason = `Thai football JSON import ${randomUUID()}`;
  const audit = [
    ...created.map((after) => ({
      action: "create_thai_football_match",
      before: null,
      after,
    })),
    ...edits.map(({ before, after }) => ({
      action: "update_thai_football_match",
      before,
      after,
    })),
  ];
  await tx.insert(fantasyAdminAuditLog).values(
    audit.map((row) => ({
      ...row,
      reason,
      entityType: "thai_football_match",
      entityId: row.after.id,
      changedBy: auditActor,
    })),
  );
  return {
    ok: true,
    created: created.length,
    updated: edits.length,
    duplicates: plan.rows.filter((row) => row.kind === "duplicate").length,
  };
}
