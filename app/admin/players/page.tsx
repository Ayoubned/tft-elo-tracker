import Leaderboard from "@/components/leaderboard";
export default function AdminPlayersPage() { return <main className="mx-auto min-h-screen max-w-6xl px-5 py-9"><h1 className="mb-2 text-3xl font-black">Competition & players</h1><p className="mb-7 text-sm text-slate-400">Manage the race entrants and synchronize their ranked data.</p><Leaderboard adminMode /></main>; }
