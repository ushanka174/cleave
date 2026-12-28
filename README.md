# SFOTH IV — Multiplayer (WebSocket + Node.js)

Classic Roblox *Sword Fights on the Heights IV* (R6) 3D arena rewritten for real-time WebSocket multiplayer, with automatic Solo Mode fallback if no server is connected.

## What's New & Fixed

- **Multiplayer architecture**:
  - `server/server.js`: Authoritative Node.js + `ws` server with 20 Hz state sync, server-validated PvP sword combat (slash & lunge reach/arc/cooldown checks), knockback, KO/streak leaderboard, passive HP regeneration, auto-respawn, and a synchronized disappearing-tile phase clock.
  - `js/net.js`: WebSocket client with smooth remote player interpolation, floating nameplates/HP bars, leaderboard UI, display name & server URL settings, and `?server=wss://...` URL parameter support.
- **Bug fixes included**:
  - Fixed ladder jump-off bug (`js/physics.js`) where pressing `Space` immediately re-engaged climbing and cancelled the jump.
  - Clamped the training dummy to the spawn deck so it can no longer be knocked into mid-air (`js/combat.js`).
  - Cached shared particle geometries & materials (`js/vfx.js`) to stop GPU memory leaks.
  - Revoked the head-texture Blob URL after load (`js/rig.js`).
  - Ignored key-repeat events on toggle/respawn keys (`js/main.js`).
  - Added `pointercancel`/`pointerleave` cleanup on mobile touch buttons (`js/main.js`).
  - Throttled HUD HP updates during regen (`js/physics.js`) and expanded `LOOKS` to 6 classic Roblox outfits (`js/world.js`).
  - Handled camera ray origins inside padded AABBs (`js/camera.js`).

## Project Structure

```text
sfoth-game/
├── index.html          # Client entry point (GitHub Pages compatible)
├── package.json        # Node.js server dependencies (`ws`)
├── render.yaml         # One-click Render deployment blueprint
├── server/
│   └── server.js       # Static host + /health + WebSocket arena server
├── css/
│   └── style.css       # HUD, nameplates, leaderboard, mobile controls
└── js/
    ├── assets.js       # Embedded map, R6 GLB, sword OBJ/PNG, SFX, skybox, OST
    ├── audio.js        # Web Audio SFX manager + looping OST
    ├── textures.js     # Outward-popping 4x4 Roblox studs, stone tiles, spawn decal
    ├── rig.js          # GLB/OBJ loaders, R6 rig builder, combat/emote animations
    ├── vfx.js          # Slash smear, lunge streak, sparks, dust (pooled/cached)
    ├── world.js        # Scene, lighting, SFOTH blocks, mechanisms, 6 outfits
    ├── physics.js      # Classic Roblox physics (-196.2 / 50 / 16), ladder climbing
    ├── camera.js       # Third-person camera with spring-arm collision
    ├── combat.js       # Training dummy & local swing hit checks
    ├── net.js          # WebSocket multiplayer client & interpolation
    └── main.js         # UI/HUD, input binding, fixed-timestep loop, init
```

## Running Locally

```bash
npm install
npm start
```

Open `http://localhost:3000` in two browser tabs to test multiplayer immediately.

## Hosting: GitHub Pages (Frontend) + Node.js Backend

GitHub Pages only serves static files, so it cannot run the WebSocket server. Deploy `server/server.js` to a Node host:

1. **Render (simplest, free tier)**: Push this repo to GitHub, go to Render → **New → Blueprint** (or **Web Service**), connect the repo (`render.yaml` is already included).
2. **Connect GitHub Pages to the backend**: Once deployed, copy your server URL (`wss://<your-app>.onrender.com/ws`) and either:
   - Paste it into `window.SFOTH_DEFAULT_SERVER_URL` in `js/net.js`,
   - Open `https://<user>.github.io/<repo>/?server=wss://<your-app>.onrender.com/ws`, or
   - Enter it inside the in-game **Settings → Server URL** box.

For Supabase-backed accounts, run [`supabase-schema.sql`](supabase-schema.sql) in the Supabase SQL editor before setting `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. If Supabase initialization fails, the server falls back to the local JSON store.

*(Alternatively, just share the Render/Railway/Fly.io URL itself—`server/server.js` already serves the frontend and WebSocket on the same origin.)*

> Note: `index.html` loads Three.js, Tailwind CSS, and Google Fonts from CDNs, so an internet connection is required when opening the page.
