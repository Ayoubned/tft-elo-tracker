import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-auth";
import { getSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: "Admin session required." }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const id = typeof body.id === "string" ? body.id : "";
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const points = Number(body.points);
  const choices = Array.isArray(body.choices) ? body.choices : null;
  if (!id || prompt.length < 8 || prompt.length > 180) return NextResponse.json({ error: "Question must be between 8 and 180 characters." }, { status: 400 });
  if (description.length > 600) return NextResponse.json({ error: "Description must be 600 characters or fewer." }, { status: 400 });
  if (!Number.isInteger(points) || points < 1 || points > 1000) return NextResponse.json({ error: "Points must be a whole number from 1 to 1000." }, { status: 400 });
  if (!choices || choices.length < (body.answerType === "boolean" ? 1 : 2) || choices.length > 100 || choices.some((v: unknown) => typeof v !== "string" || !v.trim())) return NextResponse.json({ error: "Choose at least two valid answer choices." }, { status: 400 });

  const db = getSupabase();
  const { data: question, error: findError } = await db.from("pickem_questions").select("id,event_id,answer_type,resolution_mode,resolved_at").eq("id", id).eq("is_active", true).single();
  if (findError || !question) return NextResponse.json({ error: "Question not found." }, { status: 404 });
  const { data: event } = await db.from("pickem_events").select("status,locks_at").eq("id", question.event_id).single();
  if (!event || event.status !== "open" || Date.now() >= new Date(event.locks_at).getTime()) return NextResponse.json({ error: "Questions cannot be edited after the race is closed." }, { status: 409 });

  let normalizedChoices = [...new Set(choices.map((v: string) => v.trim()))];
  if (question.answer_type === "player") {
    const { data: entrants, error } = await db.from("competition_players").select("player_id").eq("competition_id", (await db.from("pickem_events").select("competition_id").eq("id", question.event_id).single()).data?.competition_id ?? "");
    if (error) return NextResponse.json({ error: "Could not validate player choices." }, { status: 500 });
    const allowed = new Set((entrants ?? []).map((p) => p.player_id));
    if (normalizedChoices.some((choice) => !allowed.has(choice))) return NextResponse.json({ error: "One or more selected players are not in this competition." }, { status: 400 });
  } else {
    if (normalizedChoices.some((choice) => choice !== "true" && choice !== "false")) return NextResponse.json({ error: "Yes/No questions can only use true and false choices." }, { status: 400 });
  }
  if (question.resolved_at) return NextResponse.json({ error: "Resolved questions cannot be edited. Reopen or reset the result first." }, { status: 409 });
  const { error } = await db.from("pickem_questions").update({ prompt, description: description || null, points, choices: normalizedChoices }).eq("id", id);
  if (error) return NextResponse.json({ error: "Could not update question." }, { status: 500 });
  return NextResponse.json({ ok: true, message: "Question updated." });
}

export async function DELETE(request: NextRequest) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: "Admin session required." }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const id = typeof body.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ error: "Question ID is required." }, { status: 400 });
  const db = getSupabase();
  const { data: question } = await db.from("pickem_questions").select("id,event_id,resolved_at").eq("id", id).eq("is_active", true).maybeSingle();
  if (!question) return NextResponse.json({ error: "Question not found." }, { status: 404 });
  const { data: event } = await db.from("pickem_events").select("status,locks_at").eq("id", question.event_id).single();
  if (!event || event.status !== "open" || Date.now() >= new Date(event.locks_at).getTime()) return NextResponse.json({ error: "Questions cannot be deleted after the race is closed." }, { status: 409 });
  if (question.resolved_at) return NextResponse.json({ error: "Resolved questions cannot be deleted." }, { status: 409 });
  // Archive rather than hard-delete: existing friends' answers and history remain intact.
  const { error } = await db.from("pickem_questions").update({ is_active: false }).eq("id", id);
  if (error) return NextResponse.json({ error: "Could not delete question." }, { status: 500 });
  return NextResponse.json({ ok: true, message: "Question removed from Pick’ems. Existing answer history was preserved." });
}
