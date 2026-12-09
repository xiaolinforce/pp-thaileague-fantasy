import { fixtureKey, type ScoreObservation } from "./model";
import {
  competitionSlug,
  readText,
  record,
  type ProviderDiagnostic,
  type ProviderFixture,
} from "./providers";

export async function readHalaScoreSnapshot(
  fixture: ProviderFixture,
  signal: AbortSignal,
  diagnostics?: ProviderDiagnostic[],
): Promise<ScoreObservation | null> {
  if (
    competitionSlug(fixture) !== "thai-league-cup" ||
    typeof location === "undefined"
  )
    return null;
  const url = new URL("/api/live-scores/halascore", location.origin);
  const text = await readText(url, signal, diagnostics);
  if (!text) return null;
  try {
    const data: unknown = JSON.parse(text);
    const score = record(data) && data[fixtureKey(fixture)];
    if (record(score) && score.source === "halascore")
      return score as ScoreObservation;
    diagnostics?.push({ stage: "match", reason: "match-not-found" });
  } catch {
    diagnostics?.push({ stage: "match", reason: "invalid-json" });
  }
  return null;
}
