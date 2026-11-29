import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { getPickemUser } from "@/lib/pickems-auth";

export async function POST(request: NextRequest) {
  const user = await getPickemUser(request);
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
  const linkedPlayerId = typeof body.linkedPlayerId === "string" && body.linkedPlayerId ? body.linkedPlayerId : null;
  if (displayName.length < 2 || displayName.length > 32) return NextResponse.json({ error: "Display name must be 2–32 characters." }, { status: 400 });
  const db = getSupabase();
  const { data: event } = await db.from("pickem_events").select("id,competition_id,locks_at,status").limit(1).maybeSingle();
  if (!event || event.status !== "open" || Date.now() >= new Date(event.locks_at).getTime()) return NextResponse.json({ error: "Pick’ems registration is closed." }, { status: 403 });
  if (linkedPlayerId) {
    const { data: player } = await db.from("competition_players").select("player_id").eq("competition_id", event.competition_id).eq("player_id", linkedPlayerId).maybeSingle();
    if (!player) return NextResponse.json({ error: "That player is not in this competition." }, { status: 400 });
  }
  const { error } = await db.from("pickem_profiles").upsert({ user_id: user.id, display_name: displayName, linked_player_id: linkedPlayerId, updated_at: new Date().toISOString() });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
