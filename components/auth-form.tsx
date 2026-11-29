"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { getBrowserSupabase } from "@/lib/supabase-browser";

export default function AuthForm({ mode }: { mode: "signin" | "signup" }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const supabase = getBrowserSupabase();
      const result = mode === "signup"
        ? await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/pickems/picks` } })
        : await supabase.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      if (mode === "signup" && !result.data.session) setMessage("Account created. Check your email and confirm your address, then sign in.");
      else router.push("/pickems/picks");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Authentication failed."); }
    finally { setBusy(false); }
  }
  return <main className="mx-auto flex min-h-[75vh] max-w-lg items-center px-5 py-12">
    <section className="w-full rounded-3xl border border-white/10 bg-white/[0.04] p-7 shadow-2xl shadow-black/20 sm:p-9">
      <Link href="/" className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-300">TFT Friends Ladder</Link>
      <h1 className="mt-5 text-3xl font-black">{mode === "signup" ? "Create your account" : "Welcome back"}</h1>
      <p className="mt-2 text-sm leading-6 text-slate-400">{mode === "signup" ? "Create a separate Pick’ems account. You can optionally link your Riot player later." : "Sign in to manage your predictions and profile."}</p>
      <form onSubmit={submit} className="mt-7 space-y-4">
        <label className="block text-sm font-medium text-slate-300">Email<input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-2 w-full rounded-xl border border-white/10 bg-black/25 px-4 py-3 outline-none focus:border-amber-300/50" placeholder="you@example.com" /></label>
        <label className="block text-sm font-medium text-slate-300">Password<input type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-2 w-full rounded-xl border border-white/10 bg-black/25 px-4 py-3 outline-none focus:border-amber-300/50" placeholder="At least 8 characters" /></label>
        <button disabled={busy} className="w-full rounded-xl bg-amber-300 px-4 py-3 font-bold text-slate-950 disabled:opacity-50">{busy ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"}</button>
      </form>
      {message && <p role="status" className="mt-4 rounded-lg border border-amber-300/20 bg-amber-300/10 p-3 text-sm text-amber-100">{message}</p>}
      <p className="mt-6 text-center text-sm text-slate-400">{mode === "signup" ? "Already have an account?" : "New to the race?"} <Link className="font-semibold text-amber-300 hover:text-amber-200" href={mode === "signup" ? "/signin" : "/signup"}>{mode === "signup" ? "Sign in" : "Create an account"}</Link></p>
      <div className="mt-7 border-t border-white/10 pt-5 text-center"><Link href="/admin/signin" className="text-xs text-slate-500 hover:text-rose-200">Administrator access</Link></div>
    </section>
  </main>;
}
