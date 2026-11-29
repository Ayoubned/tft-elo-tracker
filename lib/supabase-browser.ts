import { createClient } from "@supabase/supabase-js";

let client: ReturnType<typeof createClient> | null = null;
export function getBrowserSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are required for Pick’ems accounts.");
  if (!client) client = createClient(url, key);
  return client;
}
