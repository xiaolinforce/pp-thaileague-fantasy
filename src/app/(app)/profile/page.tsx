import { requireFantasyProfile } from "@/lib/auth/context";
import { canManageSeason } from "@/lib/fantasy/gameweek-context";
import { ProfileClient } from "./client";

export default async function ProfilePage() {
  const profile = await requireFantasyProfile("/profile");
  return <ProfileClient readOnly={!canManageSeason(profile.gameweeks)} />;
}
