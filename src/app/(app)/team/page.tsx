import TeamClient from "./client";
import { getCompetitionDataset } from "@/data/competition";
import { getFantasyState } from "@/data/fantasy";
import { getDeadlineLabels } from "@/lib/fantasy/deadline-presentation";
import { getTeamPlayerData } from "@/data/team-players";
import { getAuthSession } from "@/lib/auth/context";
import { FantasySignIn } from "@/app/fantasy-sign-in";

export default async function TeamPage() {
  const session = await getAuthSession();
  if (!session) return <FantasySignIn returnTo="/team" />;

  const [data, fantasy] = await Promise.all([
    getCompetitionDataset(),
    getFantasyState(),
  ]);
  return (
    <TeamClient
      data={await getTeamPlayerData(data, fantasy)}
      fantasy={fantasy}
      showSquadGuidance={
        Date.now() - session.user.createdAt.getTime() <= 14 * 24 * 60 * 60 * 1000
      }
      deadlineLabels={getDeadlineLabels(fantasy.gameweek.deadlineAt)}
    />
  );
}
