import { getThaiFootballMatches } from "@/data/thai-football";
import { pageMetadata } from "@/lib/seo-server";
import {
  currentBangkokMonth,
  isThaiFootballMonth,
} from "@/lib/thai-football-month";
import ThaiFootballCalendar from "./client";

export const generateMetadata = () => pageMetadata("/thai-football");

export default async function ThaiFootballPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string | string[] }>;
}) {
  const { month: requestedMonth } = await searchParams;
  const month = isThaiFootballMonth(requestedMonth)
    ? requestedMonth
    : currentBangkokMonth();
  const matches = await getThaiFootballMatches(month);

  return <ThaiFootballCalendar month={month} matches={matches} />;
}
