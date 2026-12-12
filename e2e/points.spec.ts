import { execFile, type ExecFileOptions } from "node:child_process";
import { promisify } from "node:util";
import { expect, test, type Page } from "@playwright/test";
import { getQaDatabase } from "./database.ts";
import { getGuestTeam } from "./guest.ts";
import { signInAsGuest, teamPage } from "./team.ts";

const runNode = promisify(execFile);
const nodeOptions = [
  "--conditions",
  "react-server",
  "--require",
  "./scripts/windows-node-user-info-shim.cjs",
  "--import",
  "tsx",
];

async function scoredSeason(page: Page) {
  await signInAsGuest(page);
  const { query, branchId, databaseUrl } = await getQaDatabase();
  const guest = await getGuestTeam(page, query);
  const options: ExecFileOptions = {
    env: { ...process.env, NODE_ENV: "development", DATABASE_URL: databaseUrl },
    timeout: 90_000,
  };

  return {
    query,
    guest,
    load(scenario: "gw2-final" | "gw30-final") {
      return runNode(
        process.execPath,
        [
          ...nodeOptions,
          "./scripts/run-fantasy-scenario.ts",
          scenario,
          `--branch-id=${branchId}`,
          `--season=${guest.season_slug}`,
          `--primary-team=${guest.name}`,
        ],
        scenario === "gw30-final" ? { ...options, timeout: 180_000 } : options,
      );
    },
    reset() {
      return runNode(
        process.execPath,
        [...nodeOptions, "./e2e/prepare.ts"],
        options,
      );
    },
  };
}

test("shows the selected historical score and keeps English after reload", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const { query, guest, load, reset } = await scoredSeason(page);
  try {
    await load("gw2-final");

    const scores = await query`
      select gameweek.number, score.total_points
      from fantasy_team_selections as selection
      join fantasy_team_gameweek_scores as score on score.selection_id = selection.id
      join fantasy_gameweeks as gameweek on gameweek.id = selection.fantasy_gameweek_id
      where selection.fantasy_team_id = ${guest.id} and gameweek.number in (1, 2)
      order by gameweek.number
    `;
    expect(scores.map((score) => score.number)).toEqual([1, 2]);
    const [firstWeek, secondWeek] = scores;
    expect(firstWeek.total_points).toBeGreaterThan(0);
    expect(secondWeek.total_points).toBeGreaterThan(0);

    const pointsTotal = page.locator(".points-score-card--primary strong");
    const currentGameweek = page.locator(".points-week-current:visible");
    await page.goto("/points");
    await expect(currentGameweek).toHaveText("Gameweek 02");
    await expect(pointsTotal).toHaveText(String(secondWeek.total_points));

    await page.getByRole("button", { name: "Gameweek ก่อนหน้า" }).click();
    await expect(page).toHaveURL(/\/points\?gw=1$/);
    await expect(currentGameweek).toHaveText("Gameweek 01");
    await expect(pointsTotal).toHaveText(String(firstWeek.total_points));

    await page.goto("/settings");
    await page
      .getByRole("radiogroup")
      .getByText("English", { exact: true })
      .click();
    await expect(page.getByRole("radio", { name: "English" })).toBeChecked();
    await page.goto("/points?gw=1");
    await expect(
      page.getByRole("heading", { name: "Points", exact: true }),
    ).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL(/\/points\?gw=1$/);
    await expect(
      page.getByRole("region", { name: "Gameweek score summary" }),
    ).toBeVisible();
    await expect(currentGameweek).toHaveText("Gameweek 01");
    await expect(pointsTotal).toHaveText(String(firstWeek.total_points));
  } finally {
    await reset();
  }
});

test("keeps the completed season read-only and shows final points and Overall ranks", async ({
  page,
}) => {
  test.setTimeout(360_000);
  const { query, guest, load, reset } = await scoredSeason(page);
  try {
    await load("gw30-final");
    const rows = await query`
      select standing.rank, standing.total_points, standing.gameweek_points
      from fantasy_league_standings standing
      join fantasy_leagues league on league.id = standing.fantasy_league_id
      join fantasy_gameweeks gw on gw.id = standing.through_gameweek_id
      where standing.fantasy_team_id = ${guest.id}
        and league.type = 'overall' and gw.number = 30 and gw.status = 'final'
    `;
    expect(rows).toHaveLength(1);
    const [overall] = rows;

    await page.goto("/team");
    await expect(
      page.getByRole("button", { name: /GAMEWEEK\s*30\s*ฤดูกาลสิ้นสุดแล้ว/ }),
    ).toBeVisible();
    await expect(teamPage(page).saveTeam).toBeDisabled();
    await expect(page.getByText(/ซื้อนักเตะจากตลาดนักเตะให้ครบ/)).toHaveCount(
      0,
    );

    await page.goto("/points");
    await expect(page.locator(".points-week-current:visible")).toHaveText(
      "Gameweek 30",
    );
    await expect(page.locator(".points-score-card--primary strong")).toHaveText(
      String(overall.gameweek_points),
    );

    await page.goto("/leagues");
    await expect(
      page.getByText("ฤดูกาลสิ้นสุดแล้ว", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /เข้าร่วมลีก|สร้างลีก/ }),
    ).toHaveCount(0);
    const ranking = page.getByRole("button", { name: /อันดับทั้งหมด/ });
    await expect(ranking.locator("strong")).toHaveText(String(overall.rank));
    await expect(page.locator(".league-total-score-value strong")).toHaveText(
      Number(overall.total_points).toLocaleString("th-TH"),
    );
    await ranking.click();
    const standings = page
      .getByRole("dialog", { name: "100 อันดับแรก" })
      .locator("tbody tr");
    await expect(standings).toHaveCount(100);
    await expect(standings.first().locator(".league-rank-cell")).toHaveText(
      "1",
    );
    await expect(standings.last().locator(".league-rank-cell")).toHaveText(
      "100",
    );
  } finally {
    await reset();
  }
});
