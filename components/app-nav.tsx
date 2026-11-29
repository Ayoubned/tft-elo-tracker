"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { getBrowserSupabase } from "@/lib/supabase-browser";

export default function AppNav() {
  const pathname = usePathname();
  const [signedIn, setSignedIn] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    let unsubscribe = () => {};
    try {
      const supabase = getBrowserSupabase();
      supabase.auth.getSession().then(({ data }) => setSignedIn(Boolean(data.session))).catch(() => setSignedIn(false));
      const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => setSignedIn(Boolean(session)));
      unsubscribe = () => listener.subscription.unsubscribe();
    } catch { setSignedIn(false); }
    fetch("/api/admin/session", { cache: "no-store" }).then((r) => r.json()).then((v) => setAdmin(v.authenticated === true)).catch(() => setAdmin(false));
    return unsubscribe;
  }, [pathname]);
  const links = [
    ["Leaderboard", "/"], ["Pick’ems", "/pickems"], ["My picks", "/pickems/picks"],
    ["Rankings", "/pickems/rankings"], ["Suggest", "/pickems/suggest"],
  ];
  return <div className="sticky top-0 z-40 border-b border-white/10 bg-[#090b12]/90 backdrop-blur-xl">
    <nav className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-7">
      <Link href="/" className="flex shrink-0 items-center gap-2 font-black tracking-tight"><span className="grid size-9 place-items-center rounded-xl border border-amber-300/30 bg-amber-300/10 text-xs text-amber-200">TFT</span><span className="hidden sm:inline">Friends <span className="text-amber-300">Ladder</span></span></Link>
      <button className="rounded-lg border border-white/10 px-3 py-2 text-sm sm:hidden" onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen}>Menu</button>
      <div className={`${menuOpen ? "absolute left-0 right-0 top-full flex flex-col border-b border-white/10 bg-[#0d1019] p-3" : "hidden"} gap-1 sm:static sm:flex sm:flex-row sm:items-center sm:border-0 sm:bg-transparent sm:p-0`}>
        {links.map(([label, href]) => <Link key={href} href={href} onClick={() => setMenuOpen(false)} className={`rounded-lg px-3 py-2 text-sm transition ${pathname === href || (href !== "/" && pathname.startsWith(href + "/")) ? "bg-white/10 font-semibold text-amber-200" : "text-slate-400 hover:bg-white/5 hover:text-white"}`}>{label}</Link>)}
      </div>
      <div className="hidden shrink-0 items-center gap-2 sm:flex">
        {admin ? <Link href="/admin" className="rounded-lg border border-rose-300/20 px-3 py-2 text-xs font-semibold text-rose-200">Admin</Link> : <Link href="/admin/signin" className="px-2 py-2 text-xs text-slate-500 hover:text-rose-200">Admin</Link>}
        {signedIn ? <button onClick={async () => { await getBrowserSupabase().auth.signOut(); setSignedIn(false); window.location.href = "/"; }} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/5">Sign out</button> : <><Link href="/signin" className="px-3 py-2 text-xs text-slate-300 hover:text-white">Sign in</Link><Link href="/signup" className="rounded-lg bg-amber-300 px-3 py-2 text-xs font-bold text-slate-950">Sign up</Link></>}
      </div>
    </nav>
    <div className="flex justify-end gap-3 px-4 pb-3 sm:hidden">
      {admin ? <Link href="/admin" className="text-xs text-rose-200">Admin</Link> : <Link href="/admin/signin" className="text-xs text-slate-500">Admin</Link>}
      {signedIn ? <button onClick={async () => { await getBrowserSupabase().auth.signOut(); setSignedIn(false); window.location.href = "/"; }} className="text-xs text-slate-300">Sign out</button> : <><Link href="/signin" className="text-xs text-slate-300">Sign in</Link><Link href="/signup" className="text-xs font-semibold text-amber-300">Sign up</Link></>}
    </div>
  </div>;
}
