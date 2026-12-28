# SFOTH IV — Multiplayer (WebSocket + Node.js)

Classic Roblox *Sword Fights on the Heights IV* (R6) 3D arena rewritten for real-time WebSocket multiplayer, with automatic Solo Mode fallback if no server is connected.

## Features

- **Authoritative WebSocket Multiplayer** (`server/server.js`)
  - 20 Hz state sync, server-validated PvP sword combat (slash & lunge reach, arc, cooldown checks, knockback), KO/streak scoring, passive HP regeneration, auto-respawn, and synchronized disappearing-tile timing.
  - Persistent accounts, sessions, custom skins, saved preferences, and all-time leaderboard via **Supabase Postgres** (`server/db.js` + `supabase-schema.sql`) with automatic local JSON fallback when Supabase env vars are unset.
- **Classic R6 Customization & High-Poly Accessories** (`js/rig.js`, `js/main.js`)
  - Blank solid-color R6 head with a separate curved `512×512` transparent face decal matching classic Roblox face proportions (10 selectable + 3 automatic expressions: blink, KO, frozen).
  - 9 sculpted high-poly hats (`Dominus`, `Crown`, `Valkyrie`, `Top Hat`, `Cap`, `Wizard`, `Halo`, `Bandana`, `Horns`) and 6 sculpted high-poly back accessories (`Cape`, `Wings`, `Dark Wing`, `Katanas`, `Shield`, `Jetpack`), mix-and-matchable, animated, and synced in multiplayer and Supabase.
  - Revamped procedural R6 animations for walk, run, jump, fall, climb, swim/fly, slash, lunge, and emotes.
- **Admin Controls & Proper 3D Fly**
  - Configure admins via `ADMIN_USERNAMES` (comma-separated usernames).
  - Full 3D camera-relative Fly (`WASD` toward camera, `Space` up, `Shift`/`Ctrl`/`C` down), `FlySpeed`, `WalkSpeed`, `JumpPower`, God Mode, Invisible, Heal/Heal All, Teleport, Bring/Bring All, Freeze/Unfreeze, Kill, Smite, Kick, and Announcements.

## Project Structure

```text
sfoth-multiplayer/
├── index.html          # Client entry point (GitHub Pages compatible)
├── package.json        # Node.js server dependencies (`ws`)
├── render.yaml         # One-click Render deployment blueprint
├── supabase-schema.sql # Idempotent Supabase schema, defaults, indexes & RLS
├── .env.example        # Environment variable template (no secrets)
├── server/
│   ├── server.js       # Static host, REST API, /health & WebSocket arena server
│   └── db.js           # Supabase REST store + local JSON fallback
├── css/
│   └── style.css       # HUD, nameplates, leaderboard, chat bubbles, mobile controls
└── js/
    ├── assets.js       # Embedded map, R6 GLB, sword OBJ/PNG, SFX, skybox, OST
    ├── audio.js        # Web Audio SFX manager + looping OST
    ├── textures.js     # Outward-popping 4x4 Roblox studs, stone tiles, spawn decal
    ├── rig.js          # GLB/OBJ loaders, separate face decal, high-poly accessories & animations
    ├── vfx.js          # Slash smear, lunge streak, sparks, dust, smite FX (pooled/cached)
    ├── world.js        # Scene, lighting, SFOTH blocks, mechanisms, 6 outfits
    ├── physics.js      # Classic Roblox physics (-196.2 / 50 / 16), ladder climbing, 3D fly
    ├── camera.js       # Third-person camera with spring-arm collision
    ├── combat.js       # Local swing checks & lunge handling
    ├── net.js          # WebSocket client, interpolation, accounts, skins & admin sync
    └── main.js         # UI/HUD, customization pickers, input binding, fixed-timestep loop
```

## Running Locally

```bash
cp .env.example .env
npm install
npm start
```

Open `http://localhost:3000` in two browser tabs to test multiplayer immediately.

## Supabase Setup

1. Run [`supabase-schema.sql`](supabase-schema.sql) in the Supabase SQL Editor (safe to re-run on an existing database; it updates defaults, backfills missing `face`/`hat`/`back` skin fields and `prefs` keys, creates indexes, and locks tables down to `service_role` only).
2. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in your server environment (never commit real keys or `data/`).
3. If Supabase variables are not set, the server stores accounts locally in `DATA_DIR/sfoth-data.json` (gitignored).

## Hosting: GitHub Pages (Frontend) + Node.js Backend

GitHub Pages only serves static files, so deploy `server/server.js` to a Node host:

1. **Render**: Push this repo to GitHub, go to Render → **New → Blueprint** (`render.yaml` is included), and provide `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and optionally `ADMIN_USERNAMES`.
2. **Connect GitHub Pages**: Point your client to `wss://<your-app>.onrender.com/ws` via `window.SFOTH_DEFAULT_SERVER_URL` in `js/net.js`, `?server=wss://<your-app>.onrender.com/ws`, or the in-game **Settings → Server URL** box.
