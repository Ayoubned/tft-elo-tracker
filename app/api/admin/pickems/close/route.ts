import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-auth";
import { getSupabase } from "@/lib/supabase";
import { compareRanks } from "@/lib/ranking";

export async function POST(request: NextRequest) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: "Admin session required." }, { status: 401 });
  const db = getSupabase();
  const { data: event, error: eventError } = await db.from("pickem_events").select("id,competition_id,status,locks_at,competitions(starts_at)").limit(1).maybeSingle();
  if (eventError || !event) return NextResponse.json({ error: "Pick’ems event not found." }, { status: 404 });
  if (event.status === "closed") return NextResponse.json({ error: "The race is already closed." }, { status: 409 });
  if (Date.now() < new Date(event.locks_at).getTime()) return NextResponse.json({ error: "The race cannot be closed before Pick’ems lock." }, { status: 409 });
  const competition = Array.isArray(event.competitions) ? event.competitions[0] : event.competitions;
  const [{ data: standings, error: standingsError }, { data: questions, error: questionsError }, { data: history, error: historyError }] = await Promise.all([
    db.from("leaderboard_current").select("player_id,tier,division,league_points").eq("competition_id", event.competition_id),
    db.from("pickem_questions").select("id,question_key,answer_type,resolution_mode").eq("event_id", event.id),
    db.from("rank_snapshots").select("player_id,tier,fetched_at").eq("competition_id", event.competition_id).eq("tier", "CHALLENGER").gte("fetched_at", competition?.starts_at ?? event.locks_at).order("fetched_at", { ascending: true }).limit(1),
  ]);
  if (standingsError) throw standingsError; if (questionsError) throw questionsError; if (historyError) throw historyError;
  const sorted = (standings ?? []).sort(compareRanks);
  for (const question of questions ?? []) {
    if (question.resolution_mode !== "automatic") continue;
    let resultPlayerId: string | null = null;
    let resultBoolean: boolean | null = null;
    if (question.question_key === "final_first") resultPlayerId = sorted[0]?.player_id ?? null;
    if (question.question_key === "final_second") resultPlayerId = sorted[1]?.player_id ?? null;
    if (question.question_key === "final_third") resultPlayerId = sorted[2]?.player_id ?? null;
    if (question.question_key === "first_challenger") resultPlayerId = history?.[0]?.player_id ?? null;
    if (question.question_key === "any_challenger") resultBoolean = sorted.some((player) => player.tier === "CHALLENGER");
    const hasResult = question.answer_type === "player" ? Boolean(resultPlayerId) : resultBoolean !== null;
    if (hasResult) {
      const { error } = await db.from("pickem_questions").update({ result_player_id: resultPlayerId, result_boolean: resultBoolean, resolved_at: new Date().toISOString() }).eq("id", question.id);
      if (error) throw error;
    }
  }
  const { error: closeError } = await db.from("pickem_events").update({ status: "closed", closed_at: new Date().toISOString() }).eq("id", event.id);
  if (closeError) throw closeError;
  return NextResponse.json({ ok: true, message: "Race closed. Automatic questions have been scored; unresolved questions can be resolved manually." });
}
