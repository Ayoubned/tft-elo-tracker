import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { getTftMatchHistory } from "@/lib/riot";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ playerId: string }> },
) {
  try {
    const { playerId } = await context.params;
    const supabase = getSupabase();

    const { data: competition, error: competitionError } = await supabase
      .from("competitions")
      .select("id")
      .eq("active", true)
      .maybeSingle();
    if (competitionError) throw competitionError;
    if (!competition) return NextResponse.json({ matches: [] });

    const { data: membership, error: membershipError } = await supabase
      .from("competition_players")
      .select("player_id")
      .eq("competition_id", competition.id)
      .eq("player_id", playerId)
      .maybeSingle();
    if (membershipError) throw membershipError;
    if (!membership) return NextResponse.json({ error: "Player not found in the active competition." }, { status: 404 });

    const { data: player, error: playerError } = await supabase
      .from("players")
      .select("puuid,platform")
      .eq("id", playerId)
      .maybeSingle();
    if (playerError) throw playerError;
    if (!player?.puuid) return NextResponse.json({ matches: [] });

    const requestedStart = Number(request.nextUrl.searchParams.get("start") ?? "0");
    const requestedCount = Number(request.nextUrl.searchParams.get("count") ?? "10");
    const start = Number.isFinite(requestedStart) ? Math.max(0, Math.floor(requestedStart)) : 0;
    const count = Number.isFinite(requestedCount) ? Math.max(1, Math.min(10, Math.floor(requestedCount))) : 10;
    const result = await getTftMatchHistory(player.puuid, player.platform, start, count);
    return NextResponse.json(result);
  } catch (error) {
    const status = typeof error === "object" && error !== null && "status" in error
      ? Number((error as { status: unknown }).status)
      : 500;
    console.error("Player match history error:", error);
    if (status === 403) {
      return NextResponse.json({ error: "Riot rejected the API key. Check that RIOT_API_KEY is valid and active." }, { status: 502 });
    }
    if (status === 429) {
      return NextResponse.json({ error: "Riot rate limit reached. Please try again in a little while." }, { status: 429 });
    }
    if (status === 404) return NextResponse.json({ matches: [] });
    return NextResponse.json({ error: "Unable to load TFT match history. Check the Riot API configuration." }, { status: 500 });
  }
}
