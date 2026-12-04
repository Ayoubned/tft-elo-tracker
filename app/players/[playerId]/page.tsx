"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Trophy, TrendingUp, TrendingDown, Minus, UserRound, ChevronDown } from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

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
type Point = {
  date: string;
  tier: string;
  division: string | null;
  lp: number;
  score: number;
};
type ProfilePayload = { competition: { name: string; set_name: string } | null; players: Player[] };
type HistoryPayload = { points: Point[] };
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
function dateLabel(value: string) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}
function signed(value: number) {
  return `${value > 0 ? "+" : ""}${value.toLocaleString()}`;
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

export default function PlayerProfilePage() {
  const params = useParams<{ playerId: string }>();
  const playerId = params.playerId;
  const [player, setPlayer] = useState<Player | null>(null);
  const [competitionName, setCompetitionName] = useState("");
  const [points, setPoints] = useState<Point[]>([]);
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
        const [leaderboardResponse, historyResponse, matchesResponse] = await Promise.all([
          fetch("/api/leaderboard", { cache: "no-store", signal: controller.signal }),
          fetch(`/api/players/${encodeURIComponent(playerId)}/history`, { cache: "no-store", signal: controller.signal }),
          fetch(`/api/players/${encodeURIComponent(playerId)}/matches?start=0&count=10`, { cache: "no-store", signal: controller.signal }),
        ]);
        const leaderboard = await leaderboardResponse.json() as ProfilePayload;
        const history = await historyResponse.json() as HistoryPayload & { error?: string };
        const matchPayload = await matchesResponse.json() as MatchesPayload;
        if (!leaderboardResponse.ok) throw new Error("Could not load player information.");
        if (!historyResponse.ok) throw new Error(history.error || "Could not load player history.");
        const found = leaderboard.players?.find((item) => item.player_id === playerId);
        if (!found) throw new Error("This player is not in the active competition.");
        setPlayer(found);
        setCompetitionName(`${leaderboard.competition?.name ?? "TFT Friends Ladder"} · ${leaderboard.competition?.set_name ?? ""}`);
        setPoints(history.points ?? []);
        if (matchesResponse.ok) {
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

  const delta = useMemo(
    () => points.length > 1 ? points[points.length - 1].score - points[0].score : 0,
    [points],
  );
  const peak = useMemo(() => points.reduce<Point | null>((best, point) => !best || point.score > best.score ? point : best, null), [points]);
  const totalGames = player?.wins != null && player.losses != null ? player.wins + player.losses : null;
  const winRate = totalGames && player?.wins != null ? (player.wins / totalGames) * 100 : null;
  const placementCounts = useMemo(
    () => Array.from({ length: 8 }, (_, index) => ({
      placement: `${index + 1}`,
      games: matches.slice(0, 20).filter((match) => match.placement === index + 1).length,
    })),
    [matches],
  );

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

      <section className="mt-6 rounded-2xl border border-white/10 bg-[#10131d]/90 p-5 sm:p-6">
        <button
          type="button"
          onClick={() => setLpHistoryOpen((open) => !open)}
          aria-expanded={lpHistoryOpen}
          aria-controls="lp-history-content"
          className="flex w-full flex-wrap items-center justify-between gap-3 text-left"
        >
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">Set progression</p>
            <h2 className="mt-1 text-xl font-bold text-white">LP history</h2>
            <p className="mt-1 text-xs text-slate-500">Based on saved Riot rank snapshots. Click to {lpHistoryOpen ? "collapse" : "expand"}.</p>
          </div>
          <div className="flex items-center gap-3">
            <div className={`flex items-center gap-1.5 text-sm font-semibold ${delta > 0 ? "text-emerald-300" : delta < 0 ? "text-rose-300" : "text-slate-400"}`}>
              {delta > 0 ? <TrendingUp size={16}/> : delta < 0 ? <TrendingDown size={16}/> : <Minus size={16}/>}
              {points.length > 1 ? `${signed(delta)} progression points` : "Not enough history"}
            </div>
            <ChevronDown size={18} className={`shrink-0 text-slate-400 transition-transform duration-200 ${lpHistoryOpen ? "rotate-180" : "rotate-0"}`} />
          </div>
        </button>
        {lpHistoryOpen && <div id="lp-history-content" className="mt-5">
        {points.length < 2 ? (
          <div className="grid h-64 place-items-center text-center"><div><p className="font-semibold text-slate-300">Not enough rank history yet</p><p className="mt-1 max-w-md text-xs text-slate-500">The chart appears after at least two different rank snapshots have been recorded. Unranked players can still have a profile.</p></div></div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={points} margin={{ top: 8, right: 12, bottom: 4, left: -16 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.07)" strokeDasharray="3 3"/>
                <XAxis dataKey="date" tickFormatter={dateLabel} minTickGap={32} tick={{ fill: "#64748b", fontSize: 10 }} axisLine={false} tickLine={false}/>
                <YAxis domain={["dataMin - 100", "dataMax + 100"]} tick={{ fill: "#64748b", fontSize: 10 }} axisLine={false} tickLine={false}/>
                <Tooltip contentStyle={{ background: "#171b28", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 12, color: "#e2e8f0" }} labelFormatter={(label) => dateLabel(String(label))} formatter={(value, _name, item) => [`${item.payload.tier} ${item.payload.division ?? ""} · ${item.payload.lp} LP`, "Rank"]}/>
                <Line type="monotone" dataKey="score" stroke="#fbbf24" strokeWidth={2.5} dot={{ r: 3, fill: "#fbbf24", strokeWidth: 0 }} activeDot={{ r: 5, fill: "#fde68a" }}/>
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-white/5 bg-white/[0.03] p-4"><div className="flex items-center gap-2 text-xs text-slate-500"><Trophy size={14}/> Peak recorded rank</div><p className="mt-2 font-bold text-slate-100">{peak ? `${peak.tier} ${peak.division ?? ""} · ${peak.lp} LP` : "No ranked snapshots yet"}</p></div>
          <div className="rounded-xl border border-white/5 bg-white/[0.03] p-4"><p className="text-xs text-slate-500">Recorded snapshots</p><p className="mt-2 font-bold text-slate-100">{points.length}</p></div>
        </div>
        <p className="mt-4 text-[10px] leading-relaxed text-slate-600">Progression points are a display-only score combining tier, division and LP. They are not Riot's official LP. History starts when snapshots are collected.</p>
        </div>}
      </section>

      <section className="mt-6 rounded-2xl border border-white/10 bg-[#10131d]/90 p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">Recent games</p>
            <h2 className="mt-1 text-xl font-bold text-white">Match history</h2>
            <p className="mt-1 text-xs text-slate-500">Latest TFT matches. Load 10 more whenever you want to go further back.</p>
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
                {match.traits.length > 0 && <div className="mt-3 flex flex-wrap items-center gap-2"><span className="mr-1 self-center text-[10px] font-bold uppercase tracking-wider text-slate-600">Traits</span>{match.traits.slice(0, 8).map((trait) => <div key={trait.name} title={`${cleanGameName(trait.name)} · ${trait.num_units} units`} className="flex items-center gap-1.5 rounded-lg border border-white/5 bg-white/[0.03] px-2 py-1.5"><div className="grid size-7 shrink-0 place-items-center overflow-hidden rounded-md bg-slate-800/80">{trait.imageUrl ? <img src={trait.imageUrl} alt={cleanGameName(trait.name)} loading="lazy" className="size-full object-contain"/> : <span className="text-[9px] font-bold text-slate-400">{cleanGameName(trait.name).slice(0, 2).toUpperCase()}</span>}</div><span className="text-[11px] font-semibold text-slate-300">{trait.num_units}</span></div>)}</div>}
                {match.units.length > 0 && <div className="mt-3 flex flex-wrap items-center gap-2"><span className="mr-1 self-center text-[10px] font-bold uppercase tracking-wider text-slate-600">Board</span>{match.units.map((unit, index) => <div key={`${unit.characterId}-${index}`} title={`${cleanGameName(unit.characterId)}${unit.items.length ? ` · ${unit.items.join(", ")}` : ""}`} className="relative size-12 shrink-0 overflow-hidden rounded-lg border border-amber-300/20 bg-amber-300/[0.04]">{unit.imageUrl ? <img src={unit.imageUrl} alt={cleanGameName(unit.characterId)} loading="lazy" className="size-full object-cover"/> : <div className="grid size-full place-items-center px-1 text-center text-[8px] font-semibold leading-tight text-amber-100">{cleanGameName(unit.characterId)}</div>}<span className="absolute inset-x-0 bottom-0 bg-black/75 text-center text-[10px] font-black leading-4 text-amber-300">{"★".repeat(Math.max(1, Math.min(3, unit.tier)))}</span></div>)}</div>}
              </article>
            ))}
          </div>
        )}
        {matchesHasMore && !matchesLoading && (
          <div className="mt-5 flex justify-center">
            <button
              type="button"
              onClick={loadMoreMatches}
              disabled={matchesLoadingMore}
              className="inline-flex items-center justify-center rounded-xl border border-amber-300/20 bg-amber-300/10 px-5 py-2.5 text-sm font-semibold text-amber-200 transition hover:bg-amber-300/15 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {matchesLoadingMore ? "Loading 10 more…" : matchesError ? "Retry loading more" : "Load 10 more matches"}
            </button>
          </div>
        )}
        {matchesError && matches.length > 0 && <p className="mt-3 text-center text-xs text-rose-300">{matchesError}</p>}
        <p className="mt-4 text-[10px] leading-relaxed text-slate-600">Matches are requested from Riot 10 at a time. Match details are cached by Riot's API fetch cache for five minutes, and older matches are only requested when you select Load 10 more.</p>
      </section>
    </main>
  );
}
