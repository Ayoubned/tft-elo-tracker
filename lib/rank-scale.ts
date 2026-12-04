export const RANK_TIERS = [
  "IRON", "BRONZE", "SILVER", "GOLD", "PLATINUM", "EMERALD", "DIAMOND",
  "MASTER", "GRANDMASTER", "CHALLENGER",
] as const;

const DIVISIONS = ["IV", "III", "II", "I"] as const;

export function toRankTimelineScore(tier: string, division: string | null, lp: number) {
  const tierIndex = Math.max(0, RANK_TIERS.indexOf(tier.toUpperCase() as typeof RANK_TIERS[number]));
  if (tierIndex <= 6) {
    const divisionIndex = Math.max(0, DIVISIONS.indexOf((division ?? "IV").toUpperCase() as typeof DIVISIONS[number]));
    return tierIndex * 4 + divisionIndex + Math.max(0, Math.min(99, lp)) / 100;
  }
  // Master, Grandmaster and Challenger do not use divisions.
  return tierIndex * 4 + Math.max(0, Math.min(999, lp)) / 1000;
}

export function tierAxisValue(tierIndex: number) {
  return tierIndex <= 6 ? tierIndex * 4 + 1.5 : tierIndex * 4 + 0.5;
}

export function tierFromTimelineScore(score: number) {
  if (score >= 36) return "CHALLENGER";
  if (score >= 32) return "GRANDMASTER";
  if (score >= 28) return "MASTER";
  return RANK_TIERS[Math.max(0, Math.min(6, Math.floor(score / 4)))];
}

export function rankEmblemUrl(tier: string) {
  return `https://raw.communitydragon.org/16.2/plugins/rcp-fe-lol-static-assets/global/default/images/ranked-emblem/emblem-${tier.toLowerCase()}.png`;
}
