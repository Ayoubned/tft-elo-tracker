import { NextRequest } from "next/server";
import { getSupabase } from "@/lib/supabase";

export async function getPickemUser(request: NextRequest) {
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) return null;
  const { data, error } = await getSupabase().auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}
