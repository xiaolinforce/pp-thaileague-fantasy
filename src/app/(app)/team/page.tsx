import { cache } from "react";

import TeamClient from "./client";
import { getCompetitionDataset } from "@/data/competition";
import { getFantasyState } from "@/data/fantasy";
import { getDeadlineLabels } from "@/lib/fantasy/deadline-presentation";
import { getTeamPlayerData } from "@/data/team-players";
import { getAuthSession } from "@/lib/auth/context";
import { FantasySignIn } from "@/app/fantasy-sign-in";

const getRequestTime = cache(() => Date.now());
const squadGuidanceDurationMs = 14 * 24 * 60 * 60 * 1000;

export default async function TeamPage() {
  const session = await getAuthSession();
  if (!session) return <FantasySignIn returnTo="/team" />;

  const [data, fantasy] = await Promise.all([
    getCompetitionDataset(),
    getFantasyState(),
  ]);
  return (
    <TeamClient
      key={fantasy.gameweek.id}
      data={await getTeamPlayerData(data, fantasy)}
      fantasy={fantasy}
      showSquadGuidance={
        getRequestTime() - session.user.createdAt.getTime() <=
        squadGuidanceDurationMs
      }
      deadlineLabels={getDeadlineLabels(fantasy.gameweek.deadlineAt)}
    />
  );
}
