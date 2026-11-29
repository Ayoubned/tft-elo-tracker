import Leaderboard from "@/components/leaderboard";
export default function Home() {
  return <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_rgba(116,91,48,0.18),_transparent_55%)] px-5 py-8 text-slate-100 sm:px-8">
    <div className="mx-auto max-w-6xl py-5 sm:py-9">
      <header className="mb-8 border-b border-white/10 pb-7"><div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.24em] text-amber-300"><span className="size-2 rounded-full bg-emerald-400"/> Live ranked race</div><h1 className="text-4xl font-black tracking-tight sm:text-5xl">TFT <span className="text-amber-300">Leaderboard</span></h1><p className="mt-3 max-w-xl text-sm text-slate-400">One lobby. One ladder. Bragging rights are on the line.</p></header>
      <Leaderboard />
      <footer className="mt-12 flex flex-col gap-2 border-t border-white/10 pt-5 text-xs text-slate-600 sm:flex-row sm:justify-between"><span>Unofficial community project. Not affiliated with Riot Games.</span><span>Rank data refreshes every 30 minutes.</span></footer>
    </div>
  </main>;
}
