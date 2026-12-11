import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match || process.env[match[1]] !== undefined) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    } else {
      value = value.replace(/\s+#.*$/, "").trim();
    }
    process.env[match[1]] = value;
  }
}

loadEnvFile(path.resolve(process.cwd(), ".env.local"));
loadEnvFile(path.resolve(process.cwd(), ".env"));

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const riotApiKey = process.env.RIOT_API_KEY;
if (!supabaseUrl || !serviceRoleKey || !riotApiKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, or RIOT_API_KEY.");
  process.exit(1);
}

const platforms = {
  euw1: "europe", eun1: "europe", na1: "americas", br1: "americas",
  la1: "americas", la2: "americas", kr: "asia", jp1: "asia",
  oc1: "sea", tr1: "europe", ru: "europe",
};
const applyChanges = process.argv.includes("--apply");
const db = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const mask = (value) => value.length > 12 ? `${value.slice(0, 6)}…${value.slice(-4)}` : "***";

async function resolvePuuid(player) {
  const regional = platforms[player.platform];
  if (!regional) throw new Error(`Unsupported platform "${player.platform}".`);
  const url = `https://${regional}.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(player.game_name)}/${encodeURIComponent(player.tag_line)}`;
  const response = await fetch(url, {
    headers: { "X-Riot-Token": riotApiKey },
    cache: "no-store",
  });
  if (!response.ok) {
    const error = new Error(`Riot Account-V1 returned HTTP ${response.status}`);
    error.status = response.status;
    error.retryAfter = Number(response.headers.get("Retry-After") || 0);
    throw error;
  }
  const account = await response.json();
  if (!account?.puuid || typeof account.puuid !== "string") {
    throw new Error("Riot Account-V1 response did not contain a PUUID.");
  }
  return account.puuid;
}

async function getAllPlayers() {
  const all = [];
  const pageSize = 500;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await db
      .from("players")
      .select("id,puuid,game_name,tag_line,platform")
      .order("created_at", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    all.push(...(data ?? []));
    if (!data || data.length < pageSize) break;
  }
  return all;
}

async function main() {
  const players = await getAllPlayers();
  if (!players.length) {
    console.log("No players found.");
    return;
  }

  console.log(`Found ${players.length} player records.`);
  console.log(applyChanges
    ? "APPLY MODE: matching PUUIDs will be updated in Supabase."
    : "DRY RUN: database will not be changed. Add --apply to write updates.");
  console.log("The script updates only players.puuid. Player IDs, Riot IDs, regions, memberships, snapshots, and Pick'ems remain untouched.\n");

  let resolved = 0;
  let changed = 0;
  let unchanged = 0;
  let failed = 0;

  for (let index = 0; index < players.length; index++) {
    const player = players[index];
    const label = `${player.game_name}#${player.tag_line} (${player.platform})`;
    try {
      const newPuuid = await resolvePuuid(player);
      resolved++;

      if (newPuuid === player.puuid) {
        unchanged++;
        console.log(`[${index + 1}/${players.length}] UNCHANGED ${label}`);
      } else {
        if (applyChanges) {
          const { error } = await db
            .from("players")
            .update({ puuid: newPuuid })
            .eq("id", player.id);
          if (error) throw new Error(`Supabase update failed: ${error.message}`);
        }
        changed++;
        console.log(`[${index + 1}/${players.length}] ${applyChanges ? "UPDATED" : "WOULD UPDATE"} ${label}: ${mask(player.puuid)} -> ${mask(newPuuid)}`);
      }
    } catch (error) {
      failed++;
      console.error(`[${index + 1}/${players.length}] FAILED ${label}: ${error.message}`);
      if (error.status === 429) {
        const waitMs = Math.max(5000, (error.retryAfter || 10) * 1000);
        console.log(`Riot rate limit reached. Waiting ${Math.ceil(waitMs / 1000)} seconds before continuing...`);
        await sleep(waitMs);
      }
    }

    // Stay comfortably below Riot's Personal API limit of 100 requests per 2 minutes.
    if (index < players.length - 1) await sleep(1300);
  }

  console.log("\nMigration summary");
  console.log(`Total players: ${players.length}`);
  console.log(`Resolved: ${resolved}`);
  console.log(`${applyChanges ? "Updated" : "Would update"}: ${changed}`);
  console.log(`Already current: ${unchanged}`);
  console.log(`Failed: ${failed}`);

  if (!applyChanges) {
    console.log("\nNo database changes were made. If the results look correct, run: npm run migrate:puuids -- --apply");
  } else if (failed > 0) {
    console.log("\nSome players failed. Fix the reported Riot ID/region/API issues, then safely rerun the same command.");
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error("Migration stopped:", error.message);
  process.exit(1);
});
