import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { getPickemUser } from "@/lib/pickems-auth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const db = getSupabase();
    const user = await getPickemUser(request);
    const { data: event, error: eventError } = await db.from("pickem_events")
      .select("id,title,locks_at,status,closed_at,competition_id").order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (eventError) throw eventError;
    if (!event) return NextResponse.json({ event: null, questions: [], players: [], leaderboard: [], profile: null, answers: {} });

    const [{ data: questions, error: qError }, { data: players, error: pError }, { data: entries, error: eError }] = await Promise.all([
      db.from("pickem_questions").select("id,question_key,prompt,description,choices,is_active,answer_type,points,resolution_mode,result_player_id,result_boolean,resolved_at,sort_order").eq("event_id", event.id).eq("is_active", true).order("sort_order"),
      db.from("competition_players").select("player_id,players(id,game_name,tag_line)").eq("competition_id", event.competition_id),
      db.from("pickem_entries").select("id,user_id,pickem_answers(question_id,selected_player_id,selected_boolean)").eq("event_id", event.id),
    ]);
    if (qError) throw qError; if (pError) throw pError; if (eError) throw eError;

    const userIds = (entries ?? []).map((entry: any) => entry.user_id);
    const { data: profiles, error: profilesError } = userIds.length
      ? await db.from("pickem_profiles").select("user_id,display_name,linked_player_id").in("user_id", userIds)
      : { data: [], error: null };
    if (profilesError) throw profilesError;
    const profileByUser = new Map((profiles ?? []).map((row: any) => [row.user_id, row]));
    const answers: Record<string, string | boolean> = {};
    let profile: { display_name: string; linked_player_id: string | null } | null = null;
    if (user) {
      const { data: ownProfile } = await db.from("pickem_profiles").select("display_name,linked_player_id").eq("user_id", user.id).maybeSingle();
      profile = ownProfile;
      const ownEntry = (entries ?? []).find((entry: any) => entry.user_id === user.id) as any;
      for (const answer of ownEntry?.pickem_answers ?? []) answers[answer.question_id] = answer.selected_player_id ?? answer.selected_boolean;
    }

    const scoreRows = (entries ?? []).map((entry: any) => {
      let score = 0; let correct = 0;
      for (const question of questions ?? []) {
        if (!question.resolved_at) continue;
        const answer = (entry.pickem_answers ?? []).find((a: any) => a.question_id === question.id);
        const isCorrect = question.answer_type === "player"
          ? Boolean(answer?.selected_player_id && answer.selected_player_id === question.result_player_id)
          : answer?.selected_boolean === question.result_boolean;
        if (isCorrect) { score += question.points; correct += 1; }
      }
      return { user_id: entry.user_id, display_name: profileByUser.get(entry.user_id)?.display_name || "Player", score, correct };
    }).sort((a, b) => b.score - a.score || b.correct - a.correct || a.display_name.localeCompare(b.display_name));

    return NextResponse.json({ event, questions: questions ?? [], players: (players ?? []).map((row: any) => row.players).filter(Boolean), leaderboard: scoreRows, profile, answers });
  } catch (error) {
    console.error("Pick’ems load error:", error);
    return NextResponse.json({ error: "Unable to load Pick’ems." }, { status: 500 });
  }
}
