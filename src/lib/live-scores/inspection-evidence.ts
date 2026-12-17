export type ProviderMatchEvidence = {
  home: string;
  away: string;
  kickoffAt: number;
  observedAt?: number;
  homeId?: string;
  awayId?: string;
  status?: "scheduled" | "postponed" | "cancelled";
  teamMismatch?: true;
};

export type InspectProviderMatch = (match: ProviderMatchEvidence) => void;
