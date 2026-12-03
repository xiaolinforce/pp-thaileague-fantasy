import { execFile, type ExecFileOptions } from "node:child_process";
import { promisify } from "node:util";
import { expect, test } from "@playwright/test";
import { getQaDatabase } from "./database.ts";
import { getGuestTeam } from "./guest.ts";
import { signInAsGuest } from "./team.ts";

const runNode = promisify(execFile);
const nodeOptions = [
  "--conditions",
  "react-server",
  "--require",
  "./scripts/windows-node-user-info-shim.cjs",
  "--import",
  "tsx",
];

test("shows the selected historical score and keeps English after reload", async ({
  page,
}) => {
  test.setTimeout(240_000);
  await signInAsGuest(page);
  const { query, branchId, databaseUrl } = await getQaDatabase();
  const guest = await getGuestTeam(page, query);
  const options: ExecFileOptions = {
    env: { ...process.env, NODE_ENV: "development", DATABASE_URL: databaseUrl },
    timeout: 90_000,
  };

  try {
    await runNode(
      process.execPath,
      [
        ...nodeOptions,
        "./scripts/run-fantasy-scenario.ts",
        "gw2-final",
        `--branch-id=${branchId}`,
        `--season=${guest.season_slug}`,
        `--primary-team=${guest.name}`,
      ],
      options,
    );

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
    await runNode(
      process.execPath,
      [...nodeOptions, "./e2e/prepare.ts"],
      options,
    );
  }
});
