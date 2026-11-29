import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { getPickemUser } from "@/lib/pickems-auth";

export async function POST(request: NextRequest) {
  const user = await getPickemUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to suggest a question." }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  const details = typeof body.details === "string" ? body.details.trim() : "";
  const answerType = body.answerType === "boolean" ? "boolean" : body.answerType === "player" ? "player" : null;
  if (prompt.length < 8 || prompt.length > 180) return NextResponse.json({ error: "Question must be between 8 and 180 characters." }, { status: 400 });
  if (details.length > 600) return NextResponse.json({ error: "Extra details must be 600 characters or fewer." }, { status: 400 });
  if (!answerType) return NextResponse.json({ error: "Choose whether the answer is a player or yes/no." }, { status: 400 });

  const db = getSupabase();
  const { data: profile } = await db.from("pickem_profiles").select("user_id").eq("user_id", user.id).maybeSingle();
  if (!profile) return NextResponse.json({ error: "Create your Pick’ems profile before suggesting a question." }, { status: 400 });
  const { data: event, error: eventError } = await db.from("pickem_events").select("id,status,locks_at").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (eventError) return NextResponse.json({ error: "Could not find the Pick’ems event." }, { status: 500 });
  if (!event || event.status !== "open" || Date.now() >= new Date(event.locks_at).getTime()) return NextResponse.json({ error: "The Pick’ems lock has passed or the race is closed. New suggestions are no longer accepted." }, { status: 403 });
  const { error } = await db.from("pickem_question_suggestions").insert({ event_id: event.id, user_id: user.id, prompt, details: details || null, answer_type: answerType });
  if (error) return NextResponse.json({ error: "Could not submit your suggestion." }, { status: 400 });
  return NextResponse.json({ ok: true, message: "Suggestion sent to the admin for review." });
}
