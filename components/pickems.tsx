"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { getBrowserSupabase } from "@/lib/supabase-browser";

type Player = { id: string; game_name: string; tag_line: string };
type Question = { id: string; question_key: string; prompt: string; description: string | null; choices: string[] | null; is_active: boolean; answer_type: "player" | "boolean"; points: number; resolution_mode: string; result_player_id: string | null; result_boolean: boolean | null; resolved_at: string | null };
type Suggestion = { id: string; prompt: string; details: string | null; answer_type: "player" | "boolean"; status: "pending" | "approved" | "denied"; admin_note: string | null; display_name: string; created_at: string };
type Payload = { event: { id: string; title: string; locks_at: string; status: string; closed_at: string | null } | null; questions: Question[]; players: Player[]; leaderboard: { user_id: string; display_name: string; score: number; correct: number }[]; profile: { display_name: string; linked_player_id: string | null } | null; answers: Record<string, string | boolean> };

type PickemsView = "overview" | "picks" | "suggest" | "rankings" | "admin";

export default function Pickems({ view = "overview" }: { view?: PickemsView }) {
  const [data, setData] = useState<Payload | null>(null);
  const [session, setSession] = useState<any>(null);
  const [displayName, setDisplayName] = useState("");
  const [linkedPlayerId, setLinkedPlayerId] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signup");
  const [admin, setAdmin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [draft, setDraft] = useState<Record<string, string | boolean>>({});
  const [suggestionPrompt, setSuggestionPrompt] = useState("");
  const [suggestionDetails, setSuggestionDetails] = useState("");
  const [suggestionAnswerType, setSuggestionAnswerType] = useState<"player" | "boolean">("player");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [editingQuestion, setEditingQuestion] = useState<string | null>(null);
  const [questionForm, setQuestionForm] = useState<{ prompt: string; description: string; points: number; choices: string[] }>({ prompt: "", description: "", points: 50, choices: [] });

  const token = session?.access_token as string | undefined;
  const headers = useMemo((): Record<string, string> => {
    if (!token) return {};
    return { Authorization: `Bearer ${token}` };
  }, [token]);
  const load = useCallback(async () => {
    const response = await fetch("/api/pickems", { headers, cache: "no-store" });
    if (response.ok) {
      const payload = await response.json() as Payload;
      setData(payload);
      if (payload.profile) { setDisplayName(payload.profile.display_name); setLinkedPlayerId(payload.profile.linked_player_id || ""); }
      setDraft(payload.answers || {});
    }
  }, [headers]);

  async function loadAdminSuggestions() {
    const response = await fetch("/api/admin/pickems/suggestions", { cache: "no-store" });
    if (response.ok) { const result = await response.json(); setSuggestions(result.suggestions ?? []); }
  }

  useEffect(() => {
    const supabase = getBrowserSupabase();
    supabase.auth.getSession().then(({ data: result }) => setSession(result.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    fetch("/api/admin/session", { cache: "no-store" }).then((r) => r.json()).then(async (v) => { const isAdmin = v.authenticated === true; setAdmin(isAdmin); if (isAdmin) await loadAdminSuggestions(); }).catch(() => setAdmin(false));
    return () => listener.subscription.unsubscribe();
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function authenticate(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const supabase = getBrowserSupabase();
      const result = authMode === "signup"
        ? await supabase.auth.signUp({ email, password })
        : await supabase.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      if (authMode === "signup" && !result.data.session) setMessage("Check your email to confirm your account, then sign in.");
      else setMessage("Signed in. Create your Pick’ems profile below.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Authentication failed."); }
    finally { setBusy(false); }
  }

  async function signOut() { await getBrowserSupabase().auth.signOut(); setSession(null); setMessage("Signed out."); }

  async function saveProfile(event: React.FormEvent) {
    event.preventDefault(); if (!token) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/pickems/me", { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ displayName, linkedPlayerId: linkedPlayerId || null }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error);
      setMessage("Profile saved."); await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not save profile."); }
    finally { setBusy(false); }
  }

  async function saveAnswer(question: Question) {
    if (!token) return setMessage("Sign in to save your picks.");
    const value = draft[question.id]; if (value === undefined || value === "") return setMessage("Choose an answer first.");
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/pickems/answers", { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ questionId: question.id, ...(question.answer_type === "player" ? { selectedPlayerId: value } : { selectedBoolean: value }) }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error);
      setMessage("Pick saved."); await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not save pick."); }
    finally { setBusy(false); }
  }


  async function submitSuggestion(event: React.FormEvent) {
    event.preventDefault();
    if (!token) return setMessage("Sign in before suggesting a question.");
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/pickems/suggestions", { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ prompt: suggestionPrompt, details: suggestionDetails, answerType: suggestionAnswerType }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error);
      setSuggestionPrompt(""); setSuggestionDetails(""); setMessage(result.message || "Suggestion submitted.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not submit suggestion."); }
    finally { setBusy(false); }
  }

  async function reviewSuggestion(suggestionId: string, action: "approve" | "deny") {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/admin/pickems/suggestions", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ suggestionId, action }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error);
      setMessage(result.message); await loadAdminSuggestions(); await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not review suggestion."); }
    finally { setBusy(false); }
  }

  function startEditQuestion(question: Question) {
    setEditingQuestion(question.id);
    setQuestionForm({ prompt: question.prompt, description: question.description ?? "", points: question.points, choices: question.choices?.length ? [...question.choices] : question.answer_type === "player" ? (data?.players ?? []).map((p) => p.id) : ["true", "false"] });
  }

  async function saveQuestionEdit(question: Question) {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/admin/pickems/questions", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: question.id, ...questionForm }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error);
      setEditingQuestion(null); setMessage(result.message); await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not update question."); }
    finally { setBusy(false); }
  }

  async function deleteQuestion(question: Question) {
    if (!window.confirm("Remove this question from Pick’ems? Existing answers will be kept in the database but hidden from the form.")) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/admin/pickems/questions", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: question.id }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error);
      setMessage(result.message); await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not remove question."); }
    finally { setBusy(false); }
  }

  async function resolveManual(question: Question) {
    const selected = draft[`result:${question.id}`];
    if (selected === undefined || selected === "") return setMessage("Choose the official result first.");
    setBusy(true);
    try {
      const response = await fetch("/api/admin/pickems/resolve", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ questionId: question.id, ...(question.answer_type === "player" ? { selectedPlayerId: selected } : { selectedBoolean: selected === "true" }) }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error);
      setMessage("Manual result saved and scores updated."); await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not save result."); }
    finally { setBusy(false); }
  }

  async function closeRace() {
    if (!window.confirm("Close the race and resolve all automatic Pick’ems questions? This cannot be undone.")) return;
    setBusy(true);
    try { const response = await fetch("/api/admin/pickems/close", { method: "POST" }); const result = await response.json(); if (!response.ok) throw new Error(result.error); setMessage(result.message); await load(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not close race."); }
    finally { setBusy(false); }
  }

  const locked = !data?.event || data.event.status !== "open" || Date.now() >= new Date(data.event.locks_at).getTime();
  const playerName = (id: string | null) => data?.players.find((player) => player.id === id) ? `${data.players.find((player) => player.id === id)!.game_name}#${data.players.find((player) => player.id === id)!.tag_line}` : "Not resolved";

  return <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_rgba(116,91,48,0.18),_transparent_55%)] px-5 py-8 text-slate-100 sm:px-8">
    <div className="mx-auto max-w-5xl">
      <header className="mb-7 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
        <div><h1 className="text-3xl font-black">{view === "admin" ? "Pick’ems administration" : view === "picks" ? "My picks" : view === "suggest" ? "Suggest a question" : view === "rankings" ? "Pick’ems rankings" : "Pick’ems"}</h1><p className="mt-2 text-sm text-slate-400">Set 19 ranked race · No prize, just bragging rights.</p></div>
        <div className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm"><div className="text-xs uppercase tracking-wider text-slate-500">Picks lock</div><div className="mt-1 font-semibold">2 Dec 2026 · 00:00 Paris time</div><div className={`mt-1 text-xs ${locked ? "text-rose-300" : "text-emerald-300"}`}>{locked ? "Locked" : "Open"}</div></div>
      </header>
      {message && <p className="mb-5 rounded-lg border border-amber-300/20 bg-amber-300/10 px-4 py-3 text-sm text-amber-100">{message}</p>}
      {view === "picks" && (!session ? <section className="mb-6 rounded-2xl border border-white/10 bg-white/[0.04] p-5"><h2 className="font-bold">Sign in to make your picks</h2><p className="mt-1 text-sm text-slate-400">Your Pick’ems account is separate from the Riot players in the race.</p><div className="mt-4 flex flex-wrap gap-3"><Link href="/signin" className="rounded-lg bg-amber-300 px-4 py-2.5 text-sm font-bold text-slate-950">Sign in</Link><Link href="/signup" className="rounded-lg border border-white/15 px-4 py-2.5 text-sm">Create account</Link></div></section> : <section className="mb-6 rounded-2xl border border-white/10 bg-white/[0.04] p-5"><h2 className="text-xl font-bold">Your Pick’ems profile</h2><form onSubmit={saveProfile} className="mt-4 grid gap-3 sm:grid-cols-2"><input className="rounded-lg border border-white/10 bg-black/30 px-3 py-3" required minLength={2} maxLength={32} placeholder="Public display name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} /><select className="rounded-lg border border-white/10 bg-black/30 px-3 py-3" value={linkedPlayerId} onChange={(e) => setLinkedPlayerId(e.target.value)}><option value="">No Riot player linked (optional)</option>{data?.players.map((p) => <option key={p.id} value={p.id}>{p.game_name}#{p.tag_line}</option>)}</select><button disabled={busy || locked} className="rounded-lg border border-amber-300/30 bg-amber-300/10 px-4 py-3 font-semibold text-amber-200 disabled:opacity-40 sm:col-span-2">Save profile</button></form><button onClick={signOut} className="mt-3 text-xs text-slate-500 hover:text-white">Sign out</button></section>)}
      {view === "picks" && <section className="mb-8"><div className="mb-4 flex items-end justify-between gap-3"><div><h2 className="text-2xl font-bold">Your picks</h2><p className="mt-1 text-sm text-slate-400">Save each answer before the lock. You can change it while picks are open.</p></div></div><div className="grid gap-3">{data?.questions.map((question) => <article key={question.id} className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{question.prompt}</h3>{question.description && <p className="mt-1 text-sm text-slate-400">{question.description}</p>}</div><span className="text-xs font-semibold text-amber-300">{question.points} pts</span></div>{question.answer_type === "player" ? <select disabled={!session || locked || !data?.profile} className="mt-4 w-full rounded-lg border border-white/10 bg-[#111522] px-3 py-3" value={String(draft[question.id] ?? "")} onChange={(e) => setDraft((old) => ({ ...old, [question.id]: e.target.value }))}><option value="">Choose a player…</option>{data?.players.filter((p) => !question.choices?.length || question.choices.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.game_name}#{p.tag_line}</option>)}</select> : <select disabled={!session || locked || !data?.profile} className="mt-4 w-full rounded-lg border border-white/10 bg-[#111522] px-3 py-3" value={draft[question.id] === undefined ? "" : String(draft[question.id])} onChange={(e) => setDraft((old) => ({ ...old, [question.id]: e.target.value === "true" }))}><option value="">Choose…</option>{(!question.choices?.length || question.choices.includes("true")) && <option value="true">Yes</option>}{(!question.choices?.length || question.choices.includes("false")) && <option value="false">No</option>}</select>}{question.resolved_at && <p className="mt-3 text-xs text-emerald-300">Result: {question.answer_type === "player" ? playerName(question.result_player_id) : question.result_boolean ? "Yes" : "No"}</p>}<button disabled={!session || locked || !data?.profile || busy} onClick={() => void saveAnswer(question)} className="mt-3 rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold hover:bg-white/15 disabled:opacity-40">Save pick</button></article>)}</div></section>}

      {view === "suggest" && <section className="mb-8 rounded-2xl border border-amber-300/20 bg-amber-300/[0.04] p-5">
        <h2 className="text-2xl font-bold">Suggest a question</h2>
        <p className="mt-1 text-sm text-slate-400">Have an idea for the race? Send it to the admin. Suggestions are private and only the admin can review the submissions.</p>
        {!session || !data?.profile ? <div className="mt-4 text-sm text-slate-300"><p>Sign in and create your Pick’ems profile to submit a suggestion.</p><div className="mt-3 flex gap-3"><Link href="/signin" className="text-amber-300">Sign in</Link><Link href="/signup" className="text-amber-300">Create account</Link></div></div> : locked ? <p className="mt-4 text-sm text-slate-300">The Pick’ems lock has passed. New suggestions are no longer accepted.</p> : <form onSubmit={submitSuggestion} className="mt-4 grid gap-3">
          <label className="grid gap-1 text-sm font-medium text-slate-300">Your question<input required minLength={8} maxLength={180} value={suggestionPrompt} onChange={(e) => setSuggestionPrompt(e.target.value)} placeholder="Example: Who will climb the most ranks?" className="rounded-lg border border-white/10 bg-black/30 px-3 py-3 text-white" /></label>
          <label className="grid gap-1 text-sm font-medium text-slate-300">Answer format<select value={suggestionAnswerType} onChange={(e) => setSuggestionAnswerType(e.target.value as "player" | "boolean")} className="rounded-lg border border-white/10 bg-[#111522] px-3 py-3 text-white"><option value="player">Choose a player</option><option value="boolean">Yes / No</option></select></label>
          <label className="grid gap-1 text-sm font-medium text-slate-300">Extra details (optional)<textarea maxLength={600} rows={3} value={suggestionDetails} onChange={(e) => setSuggestionDetails(e.target.value)} placeholder="How should this be judged? Any details for the admin?" className="rounded-lg border border-white/10 bg-black/30 px-3 py-3 text-white" /></label>
          <button disabled={busy || !suggestionPrompt.trim()} className="w-fit rounded-lg bg-amber-300 px-4 py-2 font-bold text-slate-950 disabled:opacity-40">{busy ? "Sending…" : "Submit question suggestion"}</button>
        </form>}
      </section>}

      {view === "rankings" && <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"><h2 className="text-2xl font-bold">Pick’ems rankings</h2><p className="mt-1 text-sm text-slate-400">Points are awarded when each question is resolved.</p><div className="mt-4 divide-y divide-white/10">{data?.leaderboard.map((row, index) => <div key={row.user_id} className="flex items-center justify-between py-3"><div className="flex items-center gap-3"><span className="w-7 text-sm text-slate-500">#{index + 1}</span><span className="font-semibold">{row.display_name}</span></div><div className="text-right"><div className="font-bold text-amber-300">{row.score} pts</div><div className="text-xs text-slate-500">{row.correct} correct</div></div></div>)}{!data?.leaderboard.length && <p className="py-5 text-sm text-slate-500">No entries yet.</p>}</div></section>}

      {view === "admin" && (admin ? <section className="mt-6 rounded-2xl border border-rose-300/20 bg-rose-300/5 p-5"><h2 className="font-bold text-rose-200">Admin controls</h2><p className="mt-1 text-sm text-slate-400">Close the race after the final standings are ready. Automatic questions use stored rank data. Resolve manual questions after reviewing the race.</p><div className="mt-5 rounded-xl border border-rose-300/20 bg-black/20 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold text-rose-100">Community question suggestions</h3><span className="text-xs text-slate-400">Admin only · {suggestions.filter((item) => item.status === "pending").length} pending</span></div><p className="mt-1 text-xs text-slate-500">Only this admin panel can retrieve the submitted suggestions. Approving adds the question to the Pick’ems form for 50 points.</p><div className="mt-3 space-y-3">{suggestions.map((item) => <article key={item.id} className="rounded-lg border border-white/10 bg-white/[0.03] p-3"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-slate-400">From {item.display_name} · {new Date(item.created_at).toLocaleString()}</span><span className={`text-xs font-semibold ${item.status === "pending" ? "text-amber-300" : item.status === "approved" ? "text-emerald-300" : "text-rose-300"}`}>{item.status}</span></div><p className="mt-2 font-semibold">{item.prompt}</p><p className="mt-1 text-xs text-slate-400">Answer: {item.answer_type === "player" ? "Player" : "Yes / No"}</p>{item.details && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-300">{item.details}</p>}{item.status === "pending" && <div className="mt-3 flex flex-wrap gap-2"><button disabled={busy || locked} onClick={() => void reviewSuggestion(item.id, "approve")} className="rounded-md bg-emerald-300 px-3 py-2 text-sm font-bold text-slate-950 disabled:opacity-40">Approve · add question</button><button disabled={busy} onClick={() => void reviewSuggestion(item.id, "deny")} className="rounded-md bg-rose-300/15 px-3 py-2 text-sm font-semibold text-rose-200 disabled:opacity-40">Deny</button></div>}</article>)}{!suggestions.length && <p className="py-3 text-sm text-slate-500">No suggestions submitted yet.</p>}</div></div><div className="mt-5 rounded-xl border border-rose-300/20 bg-black/20 p-4"><h3 className="font-bold text-rose-100">Manage Pick’ems questions</h3><p className="mt-1 text-xs text-slate-500">Edit wording, description, available answers and points. Removed questions are archived so existing picks are not erased.</p><div className="mt-3 space-y-3">{data?.questions.map((question) => <article key={question.id} className="rounded-lg border border-white/10 bg-white/[0.03] p-3"><div className="flex flex-wrap items-center justify-between gap-2"><div className="font-semibold">{question.prompt}</div><span className="text-xs text-amber-300">{question.points} pts</span></div>{editingQuestion === question.id ? <div className="mt-3 grid gap-3"><label className="grid gap-1 text-xs text-slate-400">Question<input value={questionForm.prompt} maxLength={180} onChange={(e) => setQuestionForm((v) => ({ ...v, prompt: e.target.value }))} className="rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white" /></label><label className="grid gap-1 text-xs text-slate-400">Description / rules<textarea value={questionForm.description} maxLength={600} rows={2} onChange={(e) => setQuestionForm((v) => ({ ...v, description: e.target.value }))} className="rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white" /></label><label className="grid gap-1 text-xs text-slate-400">Points<input type="number" min={1} max={1000} value={questionForm.points} onChange={(e) => setQuestionForm((v) => ({ ...v, points: Number(e.target.value) }))} className="w-32 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white" /></label><div><p className="mb-2 text-xs text-slate-400">Available choices</p>{question.answer_type === "player" ? <div className="grid max-h-48 gap-2 overflow-auto sm:grid-cols-2">{data?.players.map((player) => <label key={player.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={questionForm.choices.includes(player.id)} onChange={(e) => setQuestionForm((v) => ({ ...v, choices: e.target.checked ? [...v.choices, player.id] : v.choices.filter((id) => id !== player.id) }))} />{player.game_name}#{player.tag_line}</label>)}</div> : <div className="flex gap-4 text-sm"><label className="flex items-center gap-2"><input type="checkbox" checked={questionForm.choices.includes("true")} onChange={(e) => setQuestionForm((v) => ({ ...v, choices: e.target.checked ? [...v.choices, "true"] : v.choices.filter((x) => x !== "true") }))} />Yes</label><label className="flex items-center gap-2"><input type="checkbox" checked={questionForm.choices.includes("false")} onChange={(e) => setQuestionForm((v) => ({ ...v, choices: e.target.checked ? [...v.choices, "false"] : v.choices.filter((x) => x !== "false") }))} />No</label></div>}</div><div className="flex flex-wrap gap-2"><button disabled={busy || questionForm.choices.length < (question.answer_type === "boolean" ? 1 : 2)} onClick={() => void saveQuestionEdit(question)} className="rounded-md bg-emerald-300 px-3 py-2 text-sm font-bold text-slate-950 disabled:opacity-40">Save changes</button><button disabled={busy} onClick={() => setEditingQuestion(null)} className="rounded-md bg-white/10 px-3 py-2 text-sm">Cancel</button></div></div> : <div className="mt-2 flex flex-wrap gap-2"><button disabled={busy || locked || Boolean(question.resolved_at)} onClick={() => startEditQuestion(question)} className="rounded-md bg-white/10 px-3 py-2 text-sm">Edit question</button><button disabled={busy || locked || Boolean(question.resolved_at)} onClick={() => void deleteQuestion(question)} className="rounded-md bg-rose-300/15 px-3 py-2 text-sm text-rose-200">Delete question</button></div>}</article>)}</div></div><button disabled={busy || data?.event?.status === "closed"} onClick={() => void closeRace()} className="mt-4 rounded-lg bg-rose-300 px-4 py-2 font-bold text-slate-950 disabled:opacity-40">Close race and score automatic questions</button><div className="mt-5 space-y-3">{data?.questions.filter((q) => !q.resolved_at && q.resolution_mode === "admin").map((question) => <div key={question.id} className="rounded-xl border border-white/10 bg-black/20 p-4"><div className="font-semibold">{question.prompt}</div><div className="mt-1 text-xs text-slate-500">{question.resolved_at ? `Resolved: ${playerName(question.result_player_id)}` : "Needs admin result / override"}</div><div className="mt-3 flex flex-wrap gap-2"><select className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#111522] px-3 py-2" value={String(draft[`result:${question.id}`] ?? "")} onChange={(e) => setDraft((old) => ({ ...old, [`result:${question.id}`]: e.target.value }))}><option value="">Select official result…</option>{question.answer_type === "player" ? data?.players.map((p) => <option key={p.id} value={p.id}>{p.game_name}#{p.tag_line}</option>) : <><option value="true">Yes</option><option value="false">No</option></>}</select><button disabled={busy || !draft[`result:${question.id}`]} onClick={() => void resolveManual(question)} className="rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold disabled:opacity-40">Save result</button></div></div>)}</div></section> : <section className="rounded-2xl border border-rose-300/20 bg-rose-300/5 p-5"><h2 className="font-bold">Admin access required</h2><p className="mt-2 text-sm text-slate-400">Sign in with the separate admin credential to manage Pick’ems.</p><Link href="/admin/signin" className="mt-4 inline-flex rounded-lg bg-amber-300 px-4 py-2 text-sm font-bold text-slate-950">Admin sign in</Link></section>)}
      {view === "overview" && <section className="grid gap-4 sm:grid-cols-3">{[{href:"/pickems/picks",title:"Make your picks",desc:"Submit or update your predictions before the lock."},{href:"/pickems/rankings",title:"Rankings",desc:"See who is leading the Pick’ems table."},{href:"/pickems/suggest",title:"Suggest a question",desc:"Send a private suggestion for admin review."}].map((item)=><Link key={item.href} href={item.href} className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 transition hover:border-amber-300/30 hover:bg-white/[0.06]"><h2 className="font-bold">{item.title}</h2><p className="mt-2 text-sm text-slate-400">{item.desc}</p><span className="mt-4 inline-block text-sm font-semibold text-amber-300">Open →</span></Link>)}</section>}
      <footer className="mt-10 border-t border-white/10 pt-5 text-xs text-slate-600">Unofficial community feature. Not affiliated with Riot Games.</footer>
    </div>
  </main>;
}
