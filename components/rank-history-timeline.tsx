"use client";

import { useEffect, useMemo, useState, type WheelEvent } from "react";
import {
  Bar, Brush, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts";
import { rankEmblemUrl, RANK_TIERS, tierAxisValue, tierFromTimelineScore } from "@/lib/rank-scale";

type Point = {
  date: string;
  tier: string;
  division: string | null;
  lp: number;
  wins: number;
  losses: number;
  competitionId: string;
  setName: string;
  score: number;
};
type Payload = { points: Point[]; competition: { name: string; set_name: string; starts_at: string } | null; error?: string };
type Period = "30d" | "current" | "all";

const PERIODS: { id: Period; label: string }[] = [
  { id: "30d", label: "Last 30 days" },
  { id: "current", label: "Current Set" },
  { id: "all", label: "All" },
];

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}
function rankLabel(point: Point) {
  const tier = point.tier.charAt(0) + point.tier.slice(1).toLowerCase();
  return point.division && !["MASTER", "GRANDMASTER", "CHALLENGER"].includes(point.tier)
    ? `${tier} ${point.division}` : tier;
}
function axisLabel(index: number) {
  return RANK_TIERS[index].charAt(0) + RANK_TIERS[index].slice(1).toLowerCase();
}

function RankAxisTick({ x, y, payload }: { x?: number; y?: number; payload?: { value: number } }) {
  if (x == null || y == null || !payload) return null;
  const tier = tierFromTimelineScore(payload.value);
  return (
    <g transform={`translate(${x - 30},${y - 12})`}>
      <image href={rankEmblemUrl(tier)} width="24" height="24" preserveAspectRatio="xMidYMid meet" />
      <text x="29" y="16" fill="#94a3b8" fontSize="9">{tier.charAt(0) + tier.slice(1).toLowerCase()}</text>
    </g>
  );
}

function HistoryTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ payload: Point & { winsDelta: number; lossesDelta: number } }>; label?: string }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="max-w-56 rounded-xl border border-white/10 bg-[#171b28] px-3 py-2.5 text-xs shadow-xl">
      <p className="mb-1 text-slate-400">{label ? formatDate(label) : formatDate(point.date)}</p>
      <div className="flex items-center gap-2">
        <img src={rankEmblemUrl(point.tier)} alt="" className="size-8 object-contain" />
        <div><p className="font-bold text-white">{rankLabel(point)}</p><p className="text-amber-200">{point.lp.toLocaleString()} LP</p></div>
      </div>
      <p className="mt-2 text-slate-400">{point.setName}</p>
      {point.winsDelta !== 0 || point.lossesDelta !== 0 ? (
        <p className="mt-1"><span className="text-emerald-300">+{Math.max(0, point.winsDelta)}W</span><span className="mx-1 text-slate-600">/</span><span className="text-rose-300">+{Math.max(0, point.lossesDelta)}L</span> <span className="text-slate-500">since previous snapshot</span></p>
      ) : <p className="mt-1 text-slate-500">Rank snapshot</p>}
    </div>
  );
}

export default function RankHistoryTimeline({ playerId }: { playerId: string }) {
  const [period, setPeriod] = useState<Period>("current");
  const [points, setPoints] = useState<Point[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [setName, setSetName] = useState("Current Set");
  const [setStart, setSetStart] = useState<string | null>(null);
  const [zoomRange, setZoomRange] = useState({ startIndex: 0, endIndex: 0 });

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`/api/players/${encodeURIComponent(playerId)}/history?period=${period}`, {
          cache: "no-store", signal: controller.signal,
        });
        const result = await response.json() as Payload;
        if (!response.ok) throw new Error(result.error || "Could not load rank history.");
        const nextPoints = result.points ?? [];
        setPoints(nextPoints);
        setZoomRange({ startIndex: 0, endIndex: Math.max(0, nextPoints.length - 1) });
        setSetName(result.competition?.set_name ?? "Current Set");
        setSetStart(result.competition?.starts_at ?? null);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Could not load rank history.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [playerId, period]);

  const chartData = useMemo(() => points.map((point, index) => {
    const previous = points[index - 1];
    const sameSet = previous?.competitionId === point.competitionId;
    return {
      ...point,
      winsDelta: sameSet && previous ? Math.max(0, point.wins - previous.wins) : 0,
      lossesDelta: sameSet && previous ? Math.max(0, point.losses - previous.losses) : 0,
    };
  }), [points]);
  const peak = useMemo(() => points.reduce<Point | null>((best, point) => !best || point.score > best.score ? point : best, null), [points]);
  const current = points[points.length - 1] ?? null;
  const axisTicks = useMemo(() => RANK_TIERS.map((_, index) => tierAxisValue(index)), []);
  const safeStart = Math.min(zoomRange.startIndex, Math.max(0, chartData.length - 1));
  const safeEnd = Math.max(safeStart, Math.min(zoomRange.endIndex, Math.max(0, chartData.length - 1)));
  const visibleStart = chartData[safeStart]?.date;
  const visibleEnd = chartData[safeEnd]?.date;
  const visibleHours = visibleStart && visibleEnd
    ? (new Date(visibleEnd).getTime() - new Date(visibleStart).getTime()) / 3_600_000
    : Infinity;
  const tickDateFormat = visibleHours <= 48
    ? { month: "short" as const, day: "numeric" as const, hour: "2-digit" as const, minute: "2-digit" as const }
    : visibleHours <= 24 * 14
      ? { month: "short" as const, day: "numeric" as const, hour: "2-digit" as const }
      : { month: "short" as const, day: "numeric" as const };

  function handleTimelineWheel(event: WheelEvent<HTMLDivElement>) {
    if (chartData.length < 3) return;
    event.preventDefault();

    const bounds = event.currentTarget.getBoundingClientRect();
    // Account for the left rank axis and chart margins so zoom anchors near the pointer.
    const plotLeft = 70;
    const plotRight = 14;
    const plotWidth = Math.max(1, bounds.width - plotLeft - plotRight);
    const pointerRatio = Math.max(0, Math.min(1, (event.clientX - bounds.left - plotLeft) / plotWidth));

    const currentSpan = safeEnd - safeStart + 1;
    const factor = event.deltaY < 0 ? 0.7 : 1.4;
    const nextSpan = Math.max(2, Math.min(chartData.length, Math.round(currentSpan * factor)));
    if (nextSpan === currentSpan) return;

    const anchorIndex = safeStart + pointerRatio * (currentSpan - 1);
    let startIndex = Math.round(anchorIndex - pointerRatio * (nextSpan - 1));
    startIndex = Math.max(0, Math.min(chartData.length - nextSpan, startIndex));
    setZoomRange({ startIndex, endIndex: startIndex + nextSpan - 1 });
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-lg border border-white/10 bg-black/20 p-1">
          {PERIODS.map((item) => (
            <button key={item.id} type="button" onClick={() => setPeriod(item.id)} aria-pressed={period === item.id}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${period === item.id ? "bg-amber-300/15 text-amber-200" : "text-slate-500 hover:text-slate-200"}`}>
              {item.label}
            </button>
          ))}
        </div>
        <span className="text-[10px] text-slate-500">{period === "all" ? "All recorded sets" : period === "30d" ? "Current set · last 30 days" : setName}</span>
      </div>

      {loading ? (
        <div className="grid h-72 place-items-center text-sm text-slate-500">Loading rank timeline…</div>
      ) : error ? (
        <div className="grid h-64 place-items-center text-sm text-rose-300">{error}</div>
      ) : points.length === 0 ? (
        <div className="grid h-64 place-items-center text-center">
          <div><p className="font-semibold text-slate-300">No rank history recorded yet</p><p className="mt-1 max-w-md text-xs text-slate-500">The timeline starts with the first saved snapshot. It cannot recreate days before the first sync.</p></div>
        </div>
      ) : (
        <>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-500">{points.length} rank snapshots</span>
            {current && <span className="flex items-center gap-2 font-semibold text-slate-200"><img src={rankEmblemUrl(current.tier)} alt="" className="size-7 object-contain"/>{rankLabel(current)} <span className="font-normal text-slate-500">· {current.lp} LP</span></span>}
          </div>
          <div className="mb-2 flex items-center justify-between text-[10px] text-slate-500">
            <span>Scroll over the chart to zoom around your cursor</span>
            <button type="button" onClick={() => setZoomRange({ startIndex: 0, endIndex: Math.max(0, chartData.length - 1) })} className="rounded-md px-2 py-1 text-slate-400 hover:bg-white/5 hover:text-slate-200">Reset view</button>
          </div>
          <div className="h-[320px] w-full cursor-crosshair" onWheel={handleTimelineWheel} onWheelCapture={(event) => event.stopPropagation()}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 12, bottom: 4, left: 28 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.07)" strokeDasharray="3 4" />
                <XAxis dataKey="date" tickFormatter={(value) => new Intl.DateTimeFormat("en", { ...tickDateFormat, timeZone: "Europe/Paris" }).format(new Date(value))} minTickGap={visibleHours <= 48 ? 52 : 32} tick={{ fill: "#64748b", fontSize: 10 }} axisLine={false} tickLine={false}/>
                <YAxis yAxisId="rank" type="number" domain={[0, 40]} ticks={axisTicks} interval={0} width={66} tick={<RankAxisTick/>} axisLine={false} tickLine={false}/>
                <YAxis yAxisId="games" orientation="right" hide domain={["dataMin - 2", "dataMax + 2"]}/>
                <Tooltip content={<HistoryTooltip/>} cursor={{ stroke: "rgba(251,191,36,0.25)", strokeDasharray: "3 3" }}/>
                {period === "current" && setStart && <ReferenceLine x={setStart} yAxisId="rank" stroke="#64748b" strokeDasharray="3 5" label={{ value: "Set start", fill: "#64748b", fontSize: 9, position: "insideTopRight" }}/>} 
                <Bar yAxisId="games" dataKey="winsDelta" stackId="activity" fill="#34a879" fillOpacity={0.45} barSize={7} isAnimationActive={false}/>
                <Bar yAxisId="games" dataKey="lossesDelta" stackId="activity" fill="#d66b72" fillOpacity={0.4} barSize={7} isAnimationActive={false}/>
                <Line yAxisId="rank" type="stepAfter" dataKey="score" stroke="#f2b35e" strokeWidth={2.5} dot={false} activeDot={{ r: 5, fill: "#fde2a7", stroke: "#f2b35e", strokeWidth: 1.5 }} isAnimationActive={false}/>
                {chartData.length > 1 && <Brush dataKey="date" height={24} travellerWidth={8} startIndex={safeStart} endIndex={safeEnd} onChange={(range) => {
                  if (range?.startIndex != null && range?.endIndex != null) setZoomRange({ startIndex: range.startIndex, endIndex: range.endIndex });
                }} tickFormatter={(value) => new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "Europe/Paris" }).format(new Date(value))} stroke="#64748b" fill="#171b28" />}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-3 text-[10px] text-slate-500">
            <span>{visibleStart && visibleEnd ? `${formatDate(visibleStart)} — ${formatDate(visibleEnd)}` : "Full time range"}{visibleHours <= 48 ? " · hourly detail" : ""}</span>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-white/5 pt-3 text-[10px] text-slate-500">
            <div className="flex items-center gap-3"><span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-amber-300"/> Rank</span><span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-emerald-400/70"/> Wins between snapshots</span><span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-rose-400/70"/> Losses between snapshots</span></div>
            {peak && <span>Peak: <strong className="text-slate-300">{rankLabel(peak)} · {peak.lp} LP</strong></span>}
          </div>
          {period === "all" && <p className="mt-2 text-[10px] text-slate-600">All includes previous competitions. Select Current Set to focus on the active set only.</p>}
          <p className="mt-2 text-[10px] text-slate-600">Rank emblems are Riot game assets hosted by CommunityDragon. Activity bars are derived from changes between saved rank snapshots, not individual match records.</p>
        </>
      )}
    </div>
  );
}
