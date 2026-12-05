"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, UserRound, ChevronDown, BarChart3, Sparkles, Swords, Users, TrendingUp } from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import RankHistoryTimeline from "@/components/rank-history-timeline";

type Player = {
  player_id: string;
  game_name: string;
  tag_line: string;
  tier: string | null;
  division: string | null;
  league_points: number | null;
  fetched_at: string | null;
  wins: number | null;
  losses: number | null;
  position: number;
  profile_icon_id?: number | null;
  profile_icon_url?: string | null;
};
type ProfilePayload = { competition: { name: string; set_name: string } | null; players: Player[] };
type Match = {
  matchId: string;
  playedAt: string;
  gameLength: number;
  queueId: number;
  setNumber: number | null;
  placement: number;
  level: number;
  lastRound: number | null;
  timeEliminated: number | null;
  damageToPlayers: number | null;
  playersEliminated: number | null;
  augments: string[];
  traits: { name: string; num_units: number; style: number; tier_current: number; imageUrl: string | null }[];
  units: { characterId: string; tier: number; items: string[]; imageUrl: string | null }[];
};
type MatchesPayload = { matches: Match[]; nextStart: number; hasMore: boolean; error?: string };

function rankLabel(player: Player) {
  if (!player.tier) return "Unranked";
  const name = player.tier.charAt(0) + player.tier.slice(1).toLowerCase();
  return player.division && !["MASTER", "GRANDMASTER", "CHALLENGER"].includes(player.tier)
    ? `${name} ${player.division}` : name;
}
function matchDate(value: string) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}
function matchDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}
function queueLabel(queueId: number) {
  if (queueId === 1100) return "Ranked";
  if (queueId === 1090) return "Normal";
  if (queueId === 1130) return "Hyper Roll";
  if (queueId === 1160) return "Double Up";
  return "TFT Match";
}
function cleanGameName(value: string) {
  return value.replace(/^TFT\d*_/, "").replaceAll("_", " ").replace(/([a-z])([A-Z])/g, "$1 $2");
}

function unitLabel(value: string) {
  // Riot's character_id can include set/faction prefixes and numeric variants,
  // e.g. TFT16_DA_Jax19. The final underscore-delimited segment is the champion.
  const championId = value.split("_").filter(Boolean).at(-1) ?? value;
  const name = cleanGameName(championId).replace(/\d+$/, "").trim();
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : name;
}

function traitLabel(value: string) {
  // Riot trait ids can include set/faction prefixes and numeric variants,
  // e.g. TFT16_DA_Frontman19. Keep only the readable trait name.
  const traitId = value.split("_").filter(Boolean).at(-1) ?? value;
  const name = traitId.replace(/\d+$/, "").trim();
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : name;
}

function percent(value: number, total: number) {
  return total ? `${Math.round((value / total) * 100)}%` : "—";
}

export default function PlayerProfilePage() {
  const params = useParams<{ playerId: string }>();
  const playerId = params.playerId;
  const [player, setPlayer] = useState<Player | null>(null);
  const [competitionName, setCompetitionName] = useState("");
  const [lpHistoryOpen, setLpHistoryOpen] = useState(false);
  const [matches, setMatches] = useState<Match[]>([]);
  const [matchesLoading, setMatchesLoading] = useState(true);
  const [matchesLoadingMore, setMatchesLoadingMore] = useState(false);
  const [matchesHasMore, setMatchesHasMore] = useState(false);
  const [matchesNextStart, setMatchesNextStart] = useState(10);
  const [matchesError, setMatchesError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      try {
        const [leaderboardResponse, matchesResponse] = await Promise.all([
          fetch("/api/leaderboard", { cache: "no-store", signal: controller.signal }),
          fetch(`/api/players/${encodeURIComponent(playerId)}/matches?start=0&count=10`, { cache: "no-store", signal: controller.signal }),
        ]);
        const leaderboard = await leaderboardResponse.json() as ProfilePayload;
        const matchPayload = await matchesResponse.json() as MatchesPayload;
        if (!leaderboardResponse.ok) throw new Error("Could not load player information.");
        const found = leaderboard.players?.find((item) => item.player_id === playerId);
        if (!found) throw new Error("This player is not in the active competition.");
        setPlayer(found);
        setCompetitionName(`${leaderboard.competition?.name ?? "TFT Friends Ladder"} · ${leaderboard.competition?.set_name ?? ""}`);
        if (matchesResponse.ok) {
          // The API filters raw Riot IDs before mapping them into UI match data.
          setMatches(matchPayload.matches ?? []);
          setMatchesHasMore(matchPayload.hasMore ?? false);
          setMatchesNextStart(matchPayload.nextStart ?? (matchPayload.matches?.length ?? 0));
        } else setMatchesError(matchPayload.error || "Could not load match history.");
        setMatchesLoading(false);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Unable to load this profile.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setMatchesLoading(false);
        }
      }
    }
    if (playerId) void load();
    return () => controller.abort();
  }, [playerId]);

  async function loadMoreMatches() {
    if (matchesLoadingMore || !matchesHasMore) return;
    setMatchesLoadingMore(true);
    setMatchesError("");
    try {
      const response = await fetch(
        `/api/players/${encodeURIComponent(playerId)}/matches?start=${matchesNextStart}&count=10`,
        { cache: "no-store" },
      );
      const payload = await response.json() as MatchesPayload;
      if (!response.ok) throw new Error(payload.error || "Could not load more matches.");
      setMatches((current) => {
        const existing = new Set(current.map((match) => match.matchId));
        return [...current, ...(payload.matches ?? []).filter((match) => !existing.has(match.matchId))];
      });
      setMatchesHasMore(payload.hasMore ?? false);
      setMatchesNextStart(payload.nextStart ?? matchesNextStart);
    } catch (err) {
      setMatchesError(err instanceof Error ? err.message : "Could not load more matches.");
    } finally {
      setMatchesLoadingMore(false);
    }
  }

  const totalGames = player?.wins != null && player.losses != null ? player.wins + player.losses : null;
  const winRate = totalGames && player?.wins != null ? (player.wins / totalGames) * 100 : null;
  const placementCounts = useMemo(
    () => Array.from({ length: 8 }, (_, index) => ({
      placement: `${index + 1}`,
      games: matches.slice(0, 20).filter((match) => match.placement === index + 1).length,
    })),
    [matches],
  );

  const playstyleStats = useMemo(() => {
    const gameCount = matches.length;
    const unitMap = new Map<string, { count: number; placements: number[]; imageUrl: string | null }>();
    const traitMap = new Map<string, { count: number; placements: number[]; imageUrl: string | null }>();
    const pairMap = new Map<string, { units: [string, string]; count: number; placements: number[] }>();
    let threeStarGames = 0;
    let levelNineGames = 0;
    let topFour = 0;

    for (const match of matches) {
      if (match.placement <= 4) topFour += 1;
      if (match.level >= 9) levelNineGames += 1;
      if (match.units.some((unit) => unit.tier >= 3)) threeStarGames += 1;

      const seenUnits = new Set<string>();
      for (const unit of match.units) {
        const name = unitLabel(unit.characterId);
        if (seenUnits.has(name)) continue;
        seenUnits.add(name);
        const current = unitMap.get(name) ?? { count: 0, placements: [], imageUrl: unit.imageUrl };
        current.count += 1;
        current.placements.push(match.placement);
        if (!current.imageUrl && unit.imageUrl) current.imageUrl = unit.imageUrl;
        unitMap.set(name, current);
      }

      const seenTraits = new Set<string>();
      for (const trait of match.traits) {
        const name = traitLabel(trait.name);
        if (seenTraits.has(name)) continue;
        seenTraits.add(name);
        const current = traitMap.get(name) ?? { count: 0, placements: [], imageUrl: trait.imageUrl };
        current.count += 1;
        current.placements.push(match.placement);
        if (!current.imageUrl && trait.imageUrl) current.imageUrl = trait.imageUrl;
        traitMap.set(name, current);
      }

      const core = [...new Set(match.units.map((unit) => unitLabel(unit.characterId)))].slice(0, 10).sort();
      for (let i = 0; i < core.length; i += 1) {
        for (let j = i + 1; j < core.length; j += 1) {
          const key = `${core[i]}|||${core[j]}`;
          const current = pairMap.get(key) ?? { units: [core[i], core[j]], count: 0, placements: [] };
          current.count += 1;
          current.placements.push(match.placement);
          pairMap.set(key, current);
        }
      }
    }

    const sortedUnits = [...unitMap.entries()].map(([name, value]) => ({ name, ...value, average: value.placements.reduce((a, b) => a + b, 0) / value.placements.length })).sort((a, b) => b.count - a.count || a.average - b.average).slice(0, 6);
    const sortedTraits = [...traitMap.entries()].map(([name, value]) => ({ name, ...value, average: value.placements.reduce((a, b) => a + b, 0) / value.placements.length })).sort((a, b) => b.count - a.count || a.average - b.average).slice(0, 5);
    const recurringCores = [...pairMap.values()].filter((item) => item.count >= 2).map((item) => ({ ...item, average: item.placements.reduce((a, b) => a + b, 0) / item.placements.length })).sort((a, b) => b.count - a.count || a.average - b.average).slice(0, 4);
    const recent = matches.slice(0, Math.ceil(gameCount / 2));
    const older = matches.slice(Math.ceil(gameCount / 2));
    const countUnit = (games: Match[], name: string) => games.filter((game) => game.units.some((unit) => unitLabel(unit.characterId) === name)).length;
    const trends = older.length >= 3 ? sortedUnits.map((unit) => ({ name: unit.name, delta: countUnit(recent, unit.name) / recent.length - countUnit(older, unit.name) / older.length })).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 3) : [];

    return { gameCount, sortedUnits, sortedTraits, recurringCores, threeStarGames, levelNineGames, topFour, trends };
  }, [matches]);

  if (loading) return <main className="mx-auto max-w-5xl px-5 py-12 text-sm text-slate-400">Loading player profile…</main>;
  if (error || !player) return <main className="mx-auto max-w-5xl px-5 py-12"><Link href="/" className="mb-6 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-amber-200"><ArrowLeft size={16}/> Back to leaderboard</Link><p className="rounded-xl border border-rose-400/20 bg-rose-400/5 p-5 text-sm text-rose-300">{error || "Player not found."}</p></main>;

  return (
    <main className="mx-auto max-w-5xl px-5 py-8 sm:py-12">
      <Link href="/" className="mb-7 inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-amber-200"><ArrowLeft size={16}/> Back to leaderboard</Link>
      <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#10131d]/90 shadow-2xl shadow-black/20">
        <div className="border-b border-white/10 bg-gradient-to-r from-amber-300/10 via-transparent to-fuchsia-400/10 p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="size-16 shrink-0 overflow-hidden rounded-2xl border border-amber-300/20 bg-amber-300/10">{player.profile_icon_url ? <img src={player.profile_icon_url} alt={`${player.game_name} summoner icon`} className="size-full object-cover" /> : <div className="grid size-full place-items-center text-amber-200"><UserRound size={26}/></div>}</div>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">Player profile</p>
                <h1 className="mt-1 text-2xl font-black text-white sm:text-3xl">{player.game_name}</h1>
                <p className="text-sm text-slate-400">#{player.tag_line} · {competitionName}</p>
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-right">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Leaderboard position</p>
              <p className="text-2xl font-black text-amber-200">#{player.position}</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-px bg-white/10 sm:grid-cols-4">
          <div className="bg-[#10131d] p-5"><p className="text-xs text-slate-500">Current rank</p><p className="mt-2 text-lg font-bold text-slate-100">{rankLabel(player)}</p></div>
          <div className="bg-[#10131d] p-5"><p className="text-xs text-slate-500">Current LP</p><p className="mt-2 text-lg font-bold text-amber-200">{player.league_points == null ? "—" : `${player.league_points.toLocaleString()} LP`}</p></div>
          <div className="bg-[#10131d] p-5"><p className="text-xs text-slate-500">Ranked record</p><p className="mt-2 text-lg font-bold text-slate-100">{player.wins == null || player.losses == null ? "—" : `${player.wins}W · ${player.losses}L`}</p></div>
          <div className="bg-[#10131d] p-5"><p className="text-xs text-slate-500">Win rate</p><p className="mt-2 text-lg font-bold text-slate-100">{winRate == null ? "—" : `${winRate.toFixed(1)}%`}</p></div>
        </div>
      </section>

      <section className="mt-6 rounded-2xl border border-white/10 bg-[#10131d]/90 p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">Recent results</p>
            <h2 className="mt-1 text-lg font-bold text-white">Last 20 games</h2>
            <p className="mt-1 text-xs text-slate-500">Placement distribution and recent results.</p>
          </div>
          <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs text-slate-400">{Math.min(matches.length, 20)} / 20 loaded</span>
        </div>

        <div className="grid gap-4 md:grid-cols-[minmax(0,1.15fr)_minmax(250px,0.85fr)] md:items-stretch">
          <div className="min-w-0 rounded-xl border border-white/5 bg-black/15 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-300">Games by placement</p>
              <p className="text-[10px] text-slate-500">1st–8th</p>
            </div>
            {matchesLoading ? (
              <div className="h-36 animate-pulse rounded-lg bg-white/[0.03]" />
            ) : matches.length === 0 ? (
              <div className="grid h-36 place-items-center text-xs text-slate-500">No placement data yet</div>
            ) : (
              <div className="h-36 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={placementCounts} margin={{ top: 8, right: 4, bottom: 0, left: -20 }}>
                    <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.07)" strokeDasharray="3 3" />
                    <XAxis dataKey="placement" tick={{ fill: "#94a3b8", fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} width={28} tick={{ fill: "#64748b", fontSize: 9 }} axisLine={false} tickLine={false} />
                    <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }} contentStyle={{ background: "#171b28", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 10, color: "#e2e8f0", fontSize: 11 }} formatter={(value) => [`${value} ${Number(value) === 1 ? "game" : "games"}`, "Placement"]} labelFormatter={(label) => `${label}${label === "1" ? "st" : label === "2" ? "nd" : label === "3" ? "rd" : "th"}`} />
                    <Bar dataKey="games" radius={[4, 4, 0, 0]} maxBarSize={24}>
                      {placementCounts.map((entry, index) => <Cell key={entry.placement} fill={index < 4 ? "#34d399" : "#fb7185"} fillOpacity={0.85} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
            <p className="mt-1 text-center text-[10px] text-slate-600">Green = top 4 · Red = bottom 4</p>
          </div>

          <div className="min-w-0 rounded-xl border border-white/5 bg-black/15 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-300">Recent placements</p>
              <p className="text-[10px] text-slate-500">Newest first</p>
            </div>
            {matchesLoading ? (
              <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-5">
                {Array.from({ length: 10 }).map((_, index) => <div key={index} className="h-9 animate-pulse rounded-md bg-white/[0.04]" />)}
              </div>
            ) : matches.length === 0 ? (
              <div className="grid h-24 place-items-center text-xs text-slate-500">No recent results</div>
            ) : (
              <div className="grid grid-cols-5 gap-1.5">
                {matches.slice(0, 20).map((match, index) => (
                  <a
                    key={match.matchId}
                    href={`#match-${match.matchId}`}
                    title={`${match.placement}${match.placement === 1 ? "st" : match.placement === 2 ? "nd" : match.placement === 3 ? "rd" : "th"} place · ${matchDate(match.playedAt)} · ${queueLabel(match.queueId)}`}
                    className={`flex h-9 flex-col items-center justify-center rounded-md border transition hover:border-amber-300/40 ${match.placement <= 4 ? "border-emerald-400/20 bg-emerald-400/[0.08] hover:bg-emerald-400/[0.14]" : "border-rose-400/20 bg-rose-400/[0.08] hover:bg-rose-400/[0.14]"}`}
                  >
                    <span className={`text-sm font-black tabular-nums ${match.placement <= 4 ? "text-emerald-300" : "text-rose-300"}`}>{match.placement}</span>
                    <span className="text-[8px] leading-none text-slate-600">{index + 1}</span>
                  </a>
                ))}
              </div>
            )}
            {matches.length < 20 && matchesHasMore && !matchesLoading && (
              <button type="button" onClick={loadMoreMatches} disabled={matchesLoadingMore} className="mt-3 w-full rounded-lg border border-amber-300/20 bg-amber-300/10 px-3 py-2 text-[11px] font-semibold text-amber-200 transition hover:bg-amber-300/15 disabled:opacity-50">
                {matchesLoadingMore ? "Loading…" : "Load 10 more"}
              </button>
            )}
            {matchesError && <p className="mt-2 text-[10px] text-rose-300">{matchesError}</p>}
          </div>
        </div>
        <p className="mt-3 text-[10px] text-slate-600">The chart and grid use the matches already loaded. Loading more updates both without making extra requests for the statistics.</p>
      </section>

      <section className="mt-6">
        <button
          type="button"
          onClick={() => setLpHistoryOpen((open) => !open)}
          aria-expanded={lpHistoryOpen}
          aria-controls="lp-history-content"
          className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#10131d]/90 px-4 py-3 text-sm font-semibold text-slate-200 transition hover:border-amber-300/30 hover:bg-amber-300/[0.06]"
        >
          <BarChart3 size={17} className="text-amber-300" />
          {lpHistoryOpen ? "Hide LP history" : "View LP history"}
          <ChevronDown size={15} className={`text-slate-500 transition-transform ${lpHistoryOpen ? "rotate-180" : ""}`} />
        </button>
        {lpHistoryOpen && <div id="lp-history-content" className="mt-4 rounded-2xl border border-white/10 bg-[#10131d]/90 p-4 sm:p-5"><RankHistoryTimeline playerId={playerId} /></div>}
      </section>

      <section className="mt-6 rounded-2xl border border-white/10 bg-[#10131d]/90 p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">Player scouting</p>
            <h2 className="mt-1 flex items-center gap-2 text-xl font-bold text-white"><Sparkles size={19} className="text-amber-300" /> Playstyle analysis</h2>
            <p className="mt-1 text-xs text-slate-500">Patterns from the match history currently loaded.</p>
          </div>
          <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs text-slate-400">{playstyleStats.gameCount} games analysed</span>
        </div>
        {matchesLoading && matches.length === 0 ? (
          <div className="grid min-h-32 place-items-center text-sm text-slate-500">Analysing match history…</div>
        ) : playstyleStats.gameCount === 0 ? (
          <div className="rounded-xl border border-white/5 bg-black/15 p-5 text-center text-sm text-slate-500">Playstyle analysis will appear when match history is available.</div>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-white/5 bg-black/15 p-4"><p className="text-[11px] text-slate-500">Top-four rate</p><p className="mt-1 text-2xl font-black text-emerald-300">{percent(playstyleStats.topFour, playstyleStats.gameCount)}</p><p className="mt-1 text-[10px] text-slate-600">{playstyleStats.topFour} of {playstyleStats.gameCount} games</p></div>
              <div className="rounded-xl border border-white/5 bg-black/15 p-4"><p className="text-[11px] text-slate-500">3-star boards</p><p className="mt-1 text-2xl font-black text-amber-200">{percent(playstyleStats.threeStarGames, playstyleStats.gameCount)}</p><p className="mt-1 text-[10px] text-slate-600">Games with at least one 3-star unit</p></div>
              <div className="rounded-xl border border-white/5 bg-black/15 p-4"><p className="text-[11px] text-slate-500">Level 9 finishes</p><p className="mt-1 text-2xl font-black text-sky-300">{percent(playstyleStats.levelNineGames, playstyleStats.gameCount)}</p><p className="mt-1 text-[10px] text-slate-600">Games ending at level 9+</p></div>
            </div>

            <div className="mt-5 grid gap-5 lg:grid-cols-2">
              <div>
                <div className="mb-3 flex items-center gap-2"><Users size={15} className="text-amber-300"/><h3 className="text-sm font-bold text-slate-200">Most-played units</h3></div>
                <div className="space-y-2">
                  {playstyleStats.sortedUnits.map((unit) => <div key={unit.name} className="flex items-center gap-3 rounded-lg border border-white/5 bg-black/15 p-2.5">
                    <div className="size-9 shrink-0 overflow-hidden rounded-md border border-white/10 bg-slate-800">{unit.imageUrl ? <img src={unit.imageUrl} alt={unit.name} className="size-full object-cover" loading="lazy"/> : null}</div>
                    <div className="min-w-0 flex-1"><div className="flex justify-between gap-2 text-xs"><span className="truncate font-semibold text-slate-200">{unit.name}</span><span className="shrink-0 text-slate-400">{unit.count}/{playstyleStats.gameCount}</span></div><div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-amber-300/80" style={{ width: `${(unit.count / playstyleStats.gameCount) * 100}%` }}/></div></div>
                    <span className="w-12 shrink-0 text-right text-[10px] text-slate-500">Avg #{unit.average.toFixed(1)}</span>
                  </div>)}
                  {playstyleStats.sortedUnits.length === 0 && <p className="text-xs text-slate-500">No unit data available.</p>}
                </div>
              </div>

              <div>
                <div className="mb-3 flex items-center gap-2"><Swords size={15} className="text-amber-300"/><h3 className="text-sm font-bold text-slate-200">Favourite traits</h3></div>
                <div className="space-y-2">
                  {playstyleStats.sortedTraits.map((trait) => <div key={trait.name} className="flex items-center gap-3 rounded-lg border border-white/5 bg-black/15 p-2.5">
                    <div className="size-9 shrink-0 overflow-hidden rounded-md border border-white/10 bg-slate-800">{trait.imageUrl ? <img src={trait.imageUrl} alt={trait.name} className="size-full object-contain" loading="lazy"/> : null}</div>
                    <div className="min-w-0 flex-1"><div className="flex justify-between gap-2 text-xs"><span className="truncate font-semibold text-slate-200">{trait.name}</span><span className="shrink-0 text-slate-400">{trait.count}/{playstyleStats.gameCount}</span></div><div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-fuchsia-300/70" style={{ width: `${(trait.count / playstyleStats.gameCount) * 100}%` }}/></div></div>
                    <span className="w-12 shrink-0 text-right text-[10px] text-slate-500">Avg #{trait.average.toFixed(1)}</span>
                  </div>)}
                  {playstyleStats.sortedTraits.length === 0 && <p className="text-xs text-slate-500">No active traits found.</p>}
                </div>
              </div>
            </div>

            <div className="mt-5 grid gap-5 lg:grid-cols-2">
              <div className="rounded-xl border border-white/5 bg-black/15 p-4">
                <div className="mb-3 flex items-center gap-2"><Users size={15} className="text-amber-300"/><h3 className="text-sm font-bold text-slate-200">Recurring unit cores</h3></div>
                {playstyleStats.recurringCores.length ? <div className="space-y-2">{playstyleStats.recurringCores.map((core) => <div key={core.units.join("-")} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-3 py-2"><span className="text-xs font-semibold text-slate-200">{core.units.join(" + ")}</span><span className="text-[10px] text-slate-500">{core.count} games · Avg #{core.average.toFixed(1)}</span></div>)}</div> : <p className="text-xs leading-relaxed text-slate-500">Not enough repeated boards yet. Load more matches to reveal recurring unit combinations.</p>}
              </div>
              <div className="rounded-xl border border-white/5 bg-black/15 p-4">
                <div className="mb-3 flex items-center gap-2"><TrendingUp size={15} className="text-amber-300"/><h3 className="text-sm font-bold text-slate-200">Recent trends</h3></div>
                {playstyleStats.trends.length ? <div className="space-y-2">{playstyleStats.trends.map((trend) => <div key={trend.name} className="flex items-center justify-between gap-3 text-xs"><span className="text-slate-300">{trend.name}</span><span className={trend.delta >= 0 ? "text-emerald-300" : "text-rose-300"}>{trend.delta >= 0 ? "More often" : "Less often"}</span></div>)}</div> : <p className="text-xs leading-relaxed text-slate-500">Load at least 6 matches to compare the newer half of your history with the older half.</p>}
              </div>
            </div>
            <p className="mt-4 text-[10px] leading-relaxed text-slate-600">These are match-history signals, not a full replay analysis. A 3-star unit can suggest reroll play and a level 9 finish can suggest a late-game board, but neither proves the exact strategy. Unit cores are recurring pairs, not official named meta comps.</p>
          </>
        )}
        {matchesHasMore ? (
          <div className="mt-4 flex flex-col items-center gap-2">
            <button type="button" onClick={loadMoreMatches} disabled={matchesLoadingMore} className="rounded-lg border border-amber-300/20 bg-amber-300/10 px-4 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-300/15 disabled:opacity-50">
              {matchesLoadingMore ? "Loading current-set games…" : "Load 10 more current-set games"}
            </button>
            <p className="text-[10px] text-slate-600">Only Set 19 games are added to the analysis.</p>
          </div>
        ) : matches.length > 0 && !matchesLoading && (
          <p className="mt-4 text-center text-[10px] text-slate-600">No more current-set games were found in the next Riot match-history page.</p>
        )}
      </section>

      <section className="mt-6 rounded-2xl border border-white/10 bg-[#10131d]/90 p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">Recent games</p>
            <h2 className="mt-1 text-xl font-bold text-white">Match history</h2>
            <p className="mt-1 text-xs text-slate-500">Latest Set 19 matches. Use the load button below Playstyle Analysis to fetch more.</p>
          </div>
          <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs text-slate-400">{matches.length} matches</span>
        </div>
        {matchesLoading ? (
          <div className="grid min-h-40 place-items-center text-sm text-slate-500">Loading match history…</div>
        ) : matchesError && matches.length === 0 ? (
          <div className="rounded-xl border border-rose-400/20 bg-rose-400/5 p-4 text-sm text-rose-300">{matchesError}<p className="mt-2 text-xs text-slate-500">Check that RIOT_API_KEY is configured in your deployment environment and is still active.</p></div>
        ) : matches.length === 0 ? (
          <div className="grid min-h-40 place-items-center text-center"><div><p className="font-semibold text-slate-300">No recent matches found</p><p className="mt-1 text-xs text-slate-500">Riot did not return any recent TFT matches for this player.</p></div></div>
        ) : (
          <div className="space-y-3">
            {matches.map((match) => (
              <article id={`match-${match.matchId}`} key={match.matchId} className="scroll-mt-24 rounded-xl border border-white/10 bg-black/20 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className={`grid size-12 shrink-0 place-items-center rounded-xl border text-lg font-black ${match.placement <= 4 ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-300" : "border-rose-400/20 bg-rose-400/10 text-rose-300"}`}>#{match.placement}</div>
                    <div>
                      <p className="font-bold text-white">{queueLabel(match.queueId)} <span className="font-normal text-slate-500">· {match.gameLength ? matchDuration(match.gameLength) : "—"}</span></p>
                      <p className="mt-1 text-xs text-slate-500">{matchDate(match.playedAt)}{match.setNumber != null ? ` · Set ${match.setNumber}` : ""} · Level {match.level}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-3 text-right text-xs text-slate-400">
                    {match.damageToPlayers != null && <span><strong className="text-slate-200">{match.damageToPlayers.toLocaleString()}</strong> damage</span>}
                    {match.playersEliminated != null && <span><strong className="text-slate-200">{match.playersEliminated}</strong> eliminations</span>}
                  </div>
                </div>
                {match.augments.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5"><span className="mr-1 self-center text-[10px] font-bold uppercase tracking-wider text-slate-600">Augments</span>{match.augments.map((augment) => <span key={augment} className="rounded-md border border-violet-300/10 bg-violet-300/5 px-2 py-1 text-[11px] text-violet-200">{cleanGameName(augment)}</span>)}</div>}
                {match.traits.length > 0 && <div className="mt-3 flex flex-wrap items-center gap-2"><span className="mr-1 self-center text-[10px] font-bold uppercase tracking-wider text-slate-600">Traits</span>{match.traits.slice(0, 8).map((trait) => <div key={trait.name} title={`${traitLabel(trait.name)} · ${trait.num_units} units`} className="flex items-center gap-1.5 rounded-lg border border-white/5 bg-white/[0.03] px-2 py-1.5"><div className="grid size-7 shrink-0 place-items-center overflow-hidden rounded-md bg-slate-800/80">{trait.imageUrl ? <img src={trait.imageUrl} alt={traitLabel(trait.name)} loading="lazy" className="size-full object-contain"/> : <span className="text-[9px] font-bold text-slate-400">{traitLabel(trait.name).slice(0, 2).toUpperCase()}</span>}</div><span className="text-[11px] font-semibold text-slate-300">{trait.num_units}</span></div>)}</div>}
                {match.units.length > 0 && <div className="mt-3 flex flex-wrap items-center gap-2"><span className="mr-1 self-center text-[10px] font-bold uppercase tracking-wider text-slate-600">Board</span>{match.units.map((unit, index) => <div key={`${unit.characterId}-${index}`} title={`${unitLabel(unit.characterId)}${unit.items.length ? ` · ${unit.items.join(", ")}` : ""}`} className="relative size-12 shrink-0 overflow-hidden rounded-lg border border-amber-300/20 bg-amber-300/[0.04]">{unit.imageUrl ? <img src={unit.imageUrl} alt={unitLabel(unit.characterId)} loading="lazy" className="size-full object-cover"/> : <div className="grid size-full place-items-center px-1 text-center text-[8px] font-semibold leading-tight text-amber-100">{unitLabel(unit.characterId)}</div>}<span className="absolute inset-x-0 bottom-0 bg-black/75 text-center text-[10px] font-black leading-4 text-amber-300">{"★".repeat(Math.max(1, Math.min(3, unit.tier)))}</span></div>)}</div>}
              </article>
            ))}
          </div>
        )}
        {matchesError && matches.length > 0 && <p className="mt-3 text-center text-xs text-rose-300">{matchesError}</p>}
        <p className="mt-4 text-[10px] leading-relaxed text-slate-600">Riot history is requested 10 match IDs at a time. Only matches containing the current Set 19 DA identifiers are displayed or analysed; previous-set matches are discarded.</p>
      </section>
    </main>
  );
}
