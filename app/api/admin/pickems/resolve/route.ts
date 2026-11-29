import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-auth";
import { getSupabase } from "@/lib/supabase";

export async function POST(request: NextRequest) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: "Admin session required." }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const questionId = typeof body.questionId === "string" ? body.questionId : "";
  const selectedPlayerId = typeof body.selectedPlayerId === "string" ? body.selectedPlayerId : null;
  const selectedBoolean = typeof body.selectedBoolean === "boolean" ? body.selectedBoolean : null;
  if (!questionId || Number(Boolean(selectedPlayerId)) + Number(selectedBoolean !== null) !== 1) return NextResponse.json({ error: "Provide exactly one result." }, { status: 400 });
  const db = getSupabase();
  const { data: question, error: qError } = await db.from("pickem_questions").select("id,event_id,answer_type").eq("id", questionId).single();
  if (qError || !question) return NextResponse.json({ error: "Question not found." }, { status: 404 });
  if ((question.answer_type === "player") !== Boolean(selectedPlayerId)) return NextResponse.json({ error: "Result type does not match question." }, { status: 400 });
  if (selectedPlayerId) {
    const { data: event } = await db.from("pickem_events").select("competition_id").eq("id", question.event_id).single();
    const { data: entrant } = await db.from("competition_players").select("player_id").eq("competition_id", event?.competition_id ?? "").eq("player_id", selectedPlayerId).maybeSingle();
    if (!entrant) return NextResponse.json({ error: "Player is not part of this competition." }, { status: 400 });
  }
  const { error } = await db.from("pickem_questions").update({ result_player_id: selectedPlayerId, result_boolean: selectedBoolean, resolved_at: new Date().toISOString() }).eq("id", questionId);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
