const API_KEY = process.env.RIOT_API_KEY;
export const RIOT_REGIONS = {
  euw1: { label: "EUW", regional: "europe" },
  eun1: { label: "EUNE", regional: "europe" },
  na1: { label: "NA", regional: "americas" },
  br1: { label: "BR", regional: "americas" },
  la1: { label: "LAN", regional: "americas" },
  la2: { label: "LAS", regional: "americas" },
  kr: { label: "KR", regional: "asia" },
  jp1: { label: "JP", regional: "asia" },
  oc1: { label: "OCE", regional: "sea" },
  tr1: { label: "TR", regional: "europe" },
  ru: { label: "RU", regional: "europe" },
} as const;

export type RiotPlatform = keyof typeof RIOT_REGIONS;

export function isRiotPlatform(value: unknown): value is RiotPlatform {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(RIOT_REGIONS, value);
}

function regionalForPlatform(platform: RiotPlatform) {
  return RIOT_REGIONS[platform].regional;
}

async function riotFetch<T>(url: string): Promise<T> {
  if (!API_KEY) throw new Error("RIOT_API_KEY is not configured.");
  const response = await fetch(url, {
    headers: { "X-Riot-Token": API_KEY },
    cache: "no-store",
  });
  if (!response.ok) {
    const error = new Error(`Riot API returned ${response.status}.`);
    Object.assign(error, { status: response.status, retryAfter: response.headers.get("Retry-After") });
    throw error;
  }
  return response.json() as Promise<T>;
}

export type RiotAccount = { puuid: string; gameName: string; tagLine: string };
export type RiotLeagueEntry = {
  puuid: string;
  queueType: string;
  tier: string;
  rank: string;
  leaguePoints: number;
  wins: number;
  losses: number;
};

export async function getAccount(gameName: string, tagLine: string, platform: RiotPlatform) {
  const path = `/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`;
  return riotFetch<RiotAccount>(`https://${regionalForPlatform(platform)}.api.riotgames.com${path}`);
}

export async function getTftRank(puuid: string, platform: RiotPlatform) {
  const path = `/tft/league/v1/by-puuid/${encodeURIComponent(puuid)}`;
  const entries = await riotFetch<RiotLeagueEntry[]>(`https://${platform}.api.riotgames.com${path}`);
  return entries.find((entry) => entry.queueType === "RANKED_TFT") ?? null;
}


export type RiotSummoner = { puuid: string; profileIconId: number };

export async function getSummonerProfileIconId(puuid: string, platform: RiotPlatform): Promise<number | null> {
  const path = `/lol/summoner/v4/summoners/by-puuid/${encodeURIComponent(puuid)}`;
  const summoner = await riotFetch<RiotSummoner>(`https://${platform}.api.riotgames.com${path}`);
  return Number.isInteger(summoner.profileIconId) ? summoner.profileIconId : null;
}

export async function getProfileIconUrl(profileIconId: number | null): Promise<string | null> {
  if (profileIconId == null || !Number.isInteger(profileIconId) || profileIconId < 0) return null;
  try {
    const response = await fetch("https://ddragon.leagueoflegends.com/api/versions.json", {
      next: { revalidate: 86400 },
    });
    if (!response.ok) return null;
    const versions = await response.json() as string[];
    const version = versions?.[0];
    if (!version) return null;
    return `https://ddragon.leagueoflegends.com/cdn/${version}/img/profileicon/${profileIconId}.png`;
  } catch {
    return null;
  }
}


export type RiotTftUnit = {
  character_id: string;
  name?: string;
  rarity?: number;
  tier?: number;
  itemNames?: string[];
};
export type RiotTftTrait = {
  name: string;
  num_units: number;
  style: number;
  tier_current: number;
};

type TftStaticEntry = {
  id?: string;
  name?: string;
  image?: { full?: string };
};
type TftStaticFile = { data?: Record<string, TftStaticEntry> };
type TftAssetManifest = {
  champions: Record<string, string>;
  traits: Record<string, string>;
};

function normalizedTftId(value: string) {
  return value.toLowerCase().replace(/^tft\d*_/, "").replace(/[^a-z0-9]/g, "");
}

async function getTftAssetManifest(): Promise<TftAssetManifest> {
  try {
    const versionsResponse = await fetch("https://ddragon.leagueoflegends.com/api/versions.json", {
      next: { revalidate: 86400 },
    });
    if (!versionsResponse.ok) return { champions: {}, traits: {} };
    const versions = await versionsResponse.json() as string[];
    const version = versions?.[0];
    if (!version) return { champions: {}, traits: {} };

    const base = `https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US`;
    const [championsResponse, traitsResponse] = await Promise.all([
      fetch(`${base}/tft-champion.json`, { next: { revalidate: 86400 } }),
      fetch(`${base}/tft-trait.json`, { next: { revalidate: 86400 } }),
    ]);
    if (!championsResponse.ok || !traitsResponse.ok) return { champions: {}, traits: {} };

    const [championsFile, traitsFile] = await Promise.all([
      championsResponse.json() as Promise<TftStaticFile>,
      traitsResponse.json() as Promise<TftStaticFile>,
    ]);
    const toAssetMap = (file: TftStaticFile, group: "tft-champion" | "tft-trait") => {
      const result: Record<string, string> = {};
      for (const [key, entry] of Object.entries(file.data ?? {})) {
        const id = entry.id || key;
        const image = entry.image?.full;
        if (!image) continue;
        const url = `https://ddragon.leagueoflegends.com/cdn/${version}/img/${group}/${image}`;
        result[id.toLowerCase()] = url;
        result[normalizedTftId(id)] = url;
        result[normalizedTftId(entry.name || "")] ||= url;
      }
      return result;
    };

    return {
      champions: toAssetMap(championsFile, "tft-champion"),
      traits: toAssetMap(traitsFile, "tft-trait"),
    };
  } catch {
    // Match history remains usable with text labels if static assets are unavailable.
    return { champions: {}, traits: {} };
  }
}

function findTftAsset(map: Record<string, string>, id: string) {
  return map[id.toLowerCase()] || map[normalizedTftId(id)] || null;
}
export type RiotTftParticipant = {
  puuid: string;
  placement: number;
  level: number;
  last_round?: number;
  time_eliminated?: number;
  total_damage_to_players?: number;
  players_eliminated?: number;
  augments?: string[];
  traits?: RiotTftTrait[];
  units?: RiotTftUnit[];
};
export type RiotTftMatch = {
  metadata: { match_id: string; participants: string[] };
  info: {
    game_datetime: number;
    game_length: number;
    queue_id: number;
    tft_set_number?: number;
    participants: RiotTftParticipant[];
  };
};

async function riotMatchFetch<T>(url: string): Promise<T> {
  if (!API_KEY) throw new Error("RIOT_API_KEY is not configured.");
  const response = await fetch(url, {
    headers: { "X-Riot-Token": API_KEY },
    next: { revalidate: 300 },
  });
  if (!response.ok) {
    const error = new Error(`Riot Match API returned ${response.status}.`);
    Object.assign(error, { status: response.status, retryAfter: response.headers.get("Retry-After") });
    throw error;
  }
  return response.json() as Promise<T>;
}

export async function getTftMatchHistory(puuid: string, platform: RiotPlatform, start = 0, count = 10) {
  // Riot's TFT match-list endpoint allows up to 100 match IDs per request.
  // The profile UI requests only 10 at a time to avoid unnecessary API usage.
  const safeStart = Math.max(0, Math.floor(start));
  const safeCount = Math.max(1, Math.min(10, Math.floor(count)));
  const idsPath = `/tft/match/v1/matches/by-puuid/${encodeURIComponent(puuid)}/ids?start=${safeStart}&count=${safeCount}`;
  const matchIds = await riotMatchFetch<string[]>(`https://${regionalForPlatform(platform)}.api.riotgames.com${idsPath}`);
  const assetManifest = await getTftAssetManifest();

  // Fetch only this page's match details, in small batches.
  const matches: RiotTftMatch[] = [];
  const batchSize = 5;
  for (let index = 0; index < matchIds.length; index += batchSize) {
    const batch = matchIds.slice(index, index + batchSize);
    const batchMatches = await Promise.all(
      batch.map((matchId) => riotMatchFetch<RiotTftMatch>(`https://${regionalForPlatform(platform)}.api.riotgames.com/tft/match/v1/matches/${encodeURIComponent(matchId)}`)),
    );
    matches.push(...batchMatches);
  }
  // Filter EACH match using the RAW Riot IDs before mapping/formatting.
  // A page can straddle the set boundary: keep every Set 19 match in that
  // page, but never let older-set matches enter the profile or its analysis.
  // Pagination remains available while this page contains current-set data;
  // the next request will turn it off once Riot returns a page with none.
  const currentSetRawId = /(?:^|_)DA_.+19$/i;
  const results = matches
    .map((match) => {
      const participant = match.info.participants.find((item) => item.puuid === puuid);
      if (!participant) return null;
      const hasCurrentSetIds = (participant.units ?? []).some((unit) => currentSetRawId.test(unit.character_id))
        || (participant.traits ?? []).some((trait) => currentSetRawId.test(trait.name));
      if (!hasCurrentSetIds) return null;
      return {
        matchId: match.metadata.match_id,
        playedAt: new Date(match.info.game_datetime).toISOString(),
        gameLength: Math.round(match.info.game_length),
        queueId: match.info.queue_id,
        setNumber: match.info.tft_set_number ?? null,
        placement: participant.placement,
        level: participant.level,
        lastRound: participant.last_round ?? null,
        timeEliminated: participant.time_eliminated ?? null,
        damageToPlayers: participant.total_damage_to_players ?? null,
        playersEliminated: participant.players_eliminated ?? null,
        augments: participant.augments ?? [],
        traits: (participant.traits ?? [])
          .filter((trait) => trait.tier_current > 0)
          .sort((a, b) => b.num_units - a.num_units)
          .map((trait) => ({
            name: trait.name,
            num_units: trait.num_units,
            style: trait.style,
            tier_current: trait.tier_current,
            imageUrl: findTftAsset(assetManifest.traits, trait.name),
          })),
        units: (participant.units ?? []).map((unit) => ({
          characterId: unit.character_id,
          tier: unit.tier ?? 1,
          items: unit.itemNames ?? [],
          imageUrl: findTftAsset(assetManifest.champions, unit.character_id),
        })),
      };
    })
    .filter((match): match is NonNullable<typeof match> => match !== null);

  return {
    matches: results,
    nextStart: safeStart + matchIds.length,
    // If this page contains at least one current-set match, allow the user
    // to request the next page. A page with zero current-set matches ends
    // pagination, preventing endless loading through previous sets.
    hasMore: results.length > 0 && matchIds.length === safeCount,
  };
}
