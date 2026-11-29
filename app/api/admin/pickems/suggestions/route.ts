import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-auth";
import { getSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: "Admin session required." }, { status: 401 });
  const db = getSupabase();
  const { data: suggestions, error } = await db.from("pickem_question_suggestions")
    .select("id,event_id,user_id,prompt,details,answer_type,status,admin_note,question_id,created_at,reviewed_at")
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Could not load question suggestions." }, { status: 500 });
  const userIds = [...new Set((suggestions ?? []).map((item) => item.user_id))];
  const { data: profiles, error: profileError } = userIds.length
    ? await db.from("pickem_profiles").select("user_id,display_name").in("user_id", userIds)
    : { data: [], error: null };
  if (profileError) return NextResponse.json({ error: "Could not load suggestion authors." }, { status: 500 });
  const names = new Map((profiles ?? []).map((profile) => [profile.user_id, profile.display_name]));
  return NextResponse.json({ suggestions: (suggestions ?? []).map((item) => ({ ...item, display_name: names.get(item.user_id) ?? "Unknown user" })) });
}

export async function PATCH(request: NextRequest) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: "Admin session required." }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const suggestionId = typeof body.suggestionId === "string" ? body.suggestionId : "";
  const action = body.action === "approve" || body.action === "deny" ? body.action : null;
  const adminNote = typeof body.adminNote === "string" ? body.adminNote.trim().slice(0, 500) : null;
  if (!suggestionId || !action) return NextResponse.json({ error: "Choose a suggestion and approve or deny it." }, { status: 400 });

  const db = getSupabase();
  const { data: suggestion, error: suggestionError } = await db.from("pickem_question_suggestions")
    .select("id,event_id,prompt,details,answer_type,status")
    .eq("id", suggestionId).single();
  if (suggestionError || !suggestion) return NextResponse.json({ error: "Suggestion not found." }, { status: 404 });
  if (suggestion.status !== "pending") return NextResponse.json({ error: "This suggestion has already been reviewed." }, { status: 409 });

  let questionId: string | null = null;
  if (action === "approve") {
    const { data: event } = await db.from("pickem_events").select("id,locks_at,status").eq("id", suggestion.event_id).single();
    if (!event || event.status !== "open" || Date.now() >= new Date(event.locks_at).getTime()) {
      return NextResponse.json({ error: "The pick lock has passed. You can still deny this suggestion, but cannot add it as a new question." }, { status: 409 });
    }
    const { data: existingQuestions, error: questionsError } = await db.from("pickem_questions").select("sort_order").eq("event_id", event.id).order("sort_order", { ascending: false }).limit(1);
    if (questionsError) return NextResponse.json({ error: "Could not prepare the new question." }, { status: 500 });
    const key = `community_${randomUUID().replace(/-/g, "")}`;
    const { data: question, error: insertError } = await db.from("pickem_questions").insert({
      event_id: event.id,
      question_key: key,
      prompt: suggestion.prompt,
      answer_type: suggestion.answer_type,
      points: 50,
      resolution_mode: "admin",
      sort_order: (existingQuestions?.[0]?.sort_order ?? 0) + 1,
    }).select("id").single();
    if (insertError || !question) return NextResponse.json({ error: "Could not create the approved question." }, { status: 500 });
    questionId = question.id;
  }

  const { error: updateError } = await db.from("pickem_question_suggestions").update({
    status: action === "approve" ? "approved" : "denied",
    admin_note: adminNote,
    question_id: questionId,
    reviewed_at: new Date().toISOString(),
  }).eq("id", suggestionId).eq("status", "pending");
  if (updateError) return NextResponse.json({ error: "The question was processed, but the suggestion status could not be updated. Refresh before retrying." }, { status: 500 });
  return NextResponse.json({ ok: true, message: action === "approve" ? "Suggestion approved and added to Pick’ems." : "Suggestion denied." });
}
