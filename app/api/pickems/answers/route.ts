import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { getPickemUser } from "@/lib/pickems-auth";

export async function POST(request: NextRequest) {
  const user = await getPickemUser(request);
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const questionId = typeof body.questionId === "string" ? body.questionId : "";
  const selectedPlayerId = typeof body.selectedPlayerId === "string" ? body.selectedPlayerId : null;
  const selectedBoolean = typeof body.selectedBoolean === "boolean" ? body.selectedBoolean : null;
  if (!questionId || Number(Boolean(selectedPlayerId)) + Number(selectedBoolean !== null) !== 1) return NextResponse.json({ error: "Choose one answer." }, { status: 400 });
  const db = getSupabase();
  const { data: question, error: questionError } = await db.from("pickem_questions").select("id,event_id,answer_type,choices,is_active").eq("id", questionId).single();
  if (questionError || !question || !question.is_active) return NextResponse.json({ error: "Question not found." }, { status: 404 });
  const { data: event } = await db.from("pickem_events").select("id,competition_id,locks_at,status").eq("id", question.event_id).single();
  if (!event || event.status !== "open" || Date.now() >= new Date(event.locks_at).getTime()) return NextResponse.json({ error: "Picks are locked." }, { status: 403 });
  const { data: profile } = await db.from("pickem_profiles").select("user_id").eq("user_id", user.id).maybeSingle();
  if (!profile) return NextResponse.json({ error: "Create your Pick’ems profile first." }, { status: 400 });
  if ((question.answer_type === "player") !== Boolean(selectedPlayerId)) return NextResponse.json({ error: "Answer type does not match this question." }, { status: 400 });
  if (Array.isArray(question.choices) && question.choices.length && (selectedPlayerId ? !question.choices.includes(selectedPlayerId) : !question.choices.includes(String(selectedBoolean)))) return NextResponse.json({ error: "That answer is not one of the available choices." }, { status: 400 });
  if (selectedPlayerId) {
    const { data: entrant } = await db.from("competition_players").select("player_id").eq("competition_id", event.competition_id).eq("player_id", selectedPlayerId).maybeSingle();
    if (!entrant) return NextResponse.json({ error: "Player is not part of this competition." }, { status: 400 });
  }
  const { data: entry, error: entryError } = await db.from("pickem_entries").upsert({ event_id: event.id, user_id: user.id, updated_at: new Date().toISOString() }, { onConflict: "event_id,user_id" }).select("id").single();
  if (entryError) return NextResponse.json({ error: entryError.message }, { status: 400 });
  const { error } = await db.from("pickem_answers").upsert({ entry_id: entry.id, question_id: questionId, selected_player_id: selectedPlayerId, selected_boolean: selectedBoolean, updated_at: new Date().toISOString() }, { onConflict: "entry_id,question_id" });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
