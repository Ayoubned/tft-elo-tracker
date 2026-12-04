import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { toRankTimelineScore } from "@/lib/rank-scale";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ playerId: string }> },
) {
  try {
    const { playerId } = await context.params;
    const supabase = getSupabase();
    const period = request.nextUrl.searchParams.get("period") ?? "current";

    const { data: competition, error: competitionError } = await supabase
      .from("competitions")
      .select("id,name,set_name,starts_at")
      .eq("active", true)
      .maybeSingle();
    if (competitionError) throw competitionError;
    if (!competition) return NextResponse.json({ points: [], competition: null });

    const { data: membership, error: membershipError } = await supabase
      .from("competition_players")
      .select("player_id")
      .eq("competition_id", competition.id)
      .eq("player_id", playerId)
      .maybeSingle();
    if (membershipError) throw membershipError;
    if (!membership) return NextResponse.json({ error: "Player not found in the active competition." }, { status: 404 });

    let query = supabase
      .from("rank_snapshots")
      .select("tier,division,league_points,wins,losses,fetched_at,competition_id")
      .eq("player_id", playerId)
      .order("fetched_at", { ascending: true });

    if (period !== "all") query = query.eq("competition_id", competition.id);
    if (period === "30d") {
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const start = new Date(competition.starts_at);
      query = query.gte("fetched_at", (thirtyDaysAgo > start ? thirtyDaysAgo : start).toISOString());
    } else if (period !== "all") {
      query = query.gte("fetched_at", competition.starts_at);
    }

    const { data, error } = await query;
    if (error) throw error;

    let competitionNames = new Map<string, string>();
    if (period === "all") {
      const { data: competitions, error: competitionsError } = await supabase
        .from("competitions")
        .select("id,set_name");
      if (competitionsError) throw competitionsError;
      competitionNames = new Map((competitions ?? []).map((item) => [item.id, item.set_name]));
    } else {
      competitionNames.set(competition.id, competition.set_name);
    }

    const points = (data ?? []).map((snapshot) => ({
      date: snapshot.fetched_at,
      tier: snapshot.tier,
      division: snapshot.division,
      lp: snapshot.league_points,
      wins: snapshot.wins,
      losses: snapshot.losses,
      competitionId: snapshot.competition_id,
      setName: competitionNames.get(snapshot.competition_id) ?? "Previous set",
      score: toRankTimelineScore(snapshot.tier, snapshot.division, snapshot.league_points),
    }));

    return NextResponse.json({
      points,
      competition: { name: competition.name, set_name: competition.set_name, starts_at: competition.starts_at },
      period,
    });
  } catch (error) {
    console.error("Player rank history error:", error);
    return NextResponse.json({ error: "Unable to load player rank history." }, { status: 500 });
  }
}
