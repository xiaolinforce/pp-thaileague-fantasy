export const liveProviders = [
  "sportscore",
  "thscore",
  "365scores",
  "flashscore",
  "fotmob",
  "soccervista",
  "halascore",
] as const;
export type LiveProvider = (typeof liveProviders)[number];
export const providerNames: Record<LiveProvider, string> = {
  sportscore: "SportScore",
  thscore: "Thscore",
  "365scores": "365Scores",
  flashscore: "Flashscore Mobile",
  fotmob: "FotMob",
  soccervista: "SoccerVista",
  halascore: "HalaScore",
};
export const defaultProviders: LiveProvider[] = ["sportscore", "thscore"];
export const providerSites: Record<LiveProvider, string> = {
  sportscore: "https://sportscore.com/",
  thscore: "https://www.thscore99.com/",
  "365scores": "https://www.365scores.com/",
  flashscore: "https://www.flashscore.mobi/",
  fotmob: "https://www.fotmob.com/",
  soccervista: "https://www.soccervista.com/",
  halascore: "https://halascore.com/",
};
export function orderedProviders(values: readonly string[]) {
  return liveProviders.filter((provider) => values.includes(provider));
}
