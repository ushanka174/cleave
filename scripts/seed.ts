import crypto from "node:crypto";
import { getSupabaseAdmin } from "../src/lib/supabase";
import { DEFAULT_BASEPLATE_SCENE } from "../src/lib/default-scene";
import { hashPassword } from "../src/lib/password";

async function main() {
  const supabase = getSupabaseAdmin();
  const demoPassword = process.env.DEMO_USER_PASSWORD ?? "builder-demo-123";

  let { data: demo } = await supabase
    .from("users")
    .select("id, username")
    .eq("username_key", "builder")
    .maybeSingle();

  if (!demo) {
    const { data: created, error } = await supabase
      .from("users")
      .insert({
        id: crypto.randomUUID(),
        username: "Builder",
        username_key: "builder",
        password_hash: await hashPassword(demoPassword),
        status: "OFFLINE",
      })
      .select("id, username")
      .single();
    if (error) throw error;
    demo = created;
  }

  const { data: existing } = await supabase
    .from("games")
    .select("id")
    .eq("owner_id", demo.id)
    .eq("title", "Baseplate")
    .maybeSingle();

  if (existing) {
    console.log("Demo user and Baseplate already exist:", existing.id);
    return;
  }

  const gameId = crypto.randomUUID();
  const versionId = crypto.randomUUID();

  const { error: gameErr } = await supabase.from("games").insert({
    id: gameId,
    owner_id: demo.id,
    title: "Baseplate",
    description: "Simple gray grid baseplate with a spawn location.",
    thumbnail_url: "/assets/baseplate-thumb.jpg",
    is_published: true,
  });
  if (gameErr) throw gameErr;

  const { error: verErr } = await supabase.from("game_versions").insert({
    id: versionId,
    game_id: gameId,
    label: "publish",
    scene_data: DEFAULT_BASEPLATE_SCENE,
  });
  if (verErr) throw verErr;

  const { error: updErr } = await supabase
    .from("games")
    .update({ current_version_id: versionId })
    .eq("id", gameId);
  if (updErr) throw updErr;

  console.log("Seeded demo user:", demo.username, "and Baseplate game:", gameId);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
