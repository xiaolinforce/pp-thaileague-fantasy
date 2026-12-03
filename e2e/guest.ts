import { expect, type Page } from "@playwright/test";
import type { getQaDatabase } from "./database.ts";

type GuestTeam = {
  id: string;
  name: string;
  season_slug: string;
  gameweek_id: string;
  deadline_at: Date;
};

export async function getGuestTeam(
  page: Page,
  query: Awaited<ReturnType<typeof getQaDatabase>>["query"],
) {
  const response = await page.request.get("/api/auth/get-session");
  await expect(response).toBeOK();
  const session = (await response.json()) as { user?: { id?: string } } | null;
  const userId = session?.user?.id;
  if (!userId) throw new Error("The test browser has no Guest session.");

  const teams = await query`
    select team.id, team.name, season.slug as season_slug,
           gameweek.id as gameweek_id, gameweek.deadline_at
    from fantasy_managers as manager
    join fantasy_teams as team on team.manager_id = manager.id
    join fantasy_seasons as season on season.id = team.fantasy_season_id
    join fantasy_gameweeks as gameweek on gameweek.fantasy_season_id = season.id
    where manager.auth_user_id = ${userId} and gameweek.number = 1
  `;
  if (teams.length !== 1) throw new Error("Expected one Guest team.");
  return teams[0] as GuestTeam;
}
