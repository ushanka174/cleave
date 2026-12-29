# Cleave (WebSocket + Node.js)

Classic Roblox *Sword Fights on the Heights IV* (R6) 3D arena built with Three.js and a real-time authoritative WebSocket server, with automatic Solo Mode fallback (free-roam exploration) when no server is connected.

## Features

- **Authoritative WebSocket Multiplayer** (`server/server.js`)
  - 20 Hz state sync over `/ws` with server-validated PvP sword combat (reach, arc, cooldown, and knockback checks), KO/streak scoring, passive HP regeneration, auto-respawn, and synchronized disappearing-tile timing.
  - Persistent accounts, 365-day sliding sessions, custom skins, saved preferences, and top-50 all-time leaderboard via **Supabase Postgres** (`server/db.js` + `supabase-schema.sql`), with automatic local JSON fallback (`DATA_DIR/cleave-data.json`) when Supabase env vars are unset.
  - Built-in rate limiting on auth endpoints (`/api/register`, `/api/login`) and configurable per-IP connection and player caps.
- **Arena & Mechanisms** (`js/world.js`, `js/textures.js`, `js/vfx.js`)
  - Procedurally built Cleave arena with outward-popping 4×4 Roblox stud textures, stone tiles, spawn decal, courtyard bastions with glowing braziers, Grand Northern Keep, climbing ladders with twin framing rails, disappearing tiles (solid → flicker warning → vanish → respawn), and tilting wobbly plates.
  - True Roblox-style 6-sided seamless `CubeTexture` skybox (`js/skybox.js`) with sunset clouds, sun disc, and PMREM reflections.
  - Procedural Web Audio SFX with arena convolution reverb, dynamics compression, layered steel blade clangs, and looping D-Dorian duel soundtrack (`js/audio.js`).
- **Classic R6 Customization & Animations** (`js/rig.js`, `js/main.js`)
  - 6 quick outfit presets: `Crimson`, `Classic`, `Emerald`, `Gold`, `Shadow`, `Frost`, plus individual color pickers for Head, Torso, Left/Right Arms, and Left/Right Legs.
  - Blank solid-color R6 head with a separate curved face decal: **10 selectable expressions** (`Smile`, `Grin`, `Cool`, `Wink`, `Smug`, `Angry`, `Whoa`, `Happy`, `Sleepy`, `Oof`) and **3 automatic expressions** (`blink`, `ko`, `frozen`).
  - **9 hats / headgear** (`Dominus`, `Crown`, `Valkyrie`, `Top Hat`, `Cap`, `Wizard`, `Halo`, `Bandana`, `Horns`, plus `None`) and **6 back accessories** (`Cape`, `Wings`, `Dark Wing`, `Katanas`, `Shield`, `Jetpack`, plus `None`), mix-and-matchable and synced across multiplayer and Supabase.
  - Procedural R6 animations for idle, walk, sprint (with foot-strike dust puffs), jump, fall, climb, swim/fly, slash, lunge, and emotes (`Wave`, `Dance`, `Flip`).
- **HUD, Chat & Leaderboards** (`index.html`, `css/style.css`)
  - Minimal top-left HP bar and online player pill that opens the `Live` / `All-Time` leaderboard popover (Score, KOs, Streak).
  - Roblox-style chat box with world-space chat bubbles, floating damage numbers, player nameplates, and toast banners for KOs and events.
  - Unified Menu drawer holding Account / Skin Studio, Respawn, Fullscreen, Sound toggle, Outfit Preset cycler, Joystick mode, AutoJump mode, Server URL override, and Reset Position.
- **Mobile & Touch Support**
  - Responsive virtual analog joystick and `RUN`, `JUMP`, and `SLASH` touch buttons, with configurable Joystick visibility and AutoJump (`Auto` / `On` / `Off`).
- **Admin Controls & 3D Fly**
  - Verified accounts listed in `ADMIN_USERNAMES` unlock the **Admin Powers** panel (`★` button) and chat slash commands.
  - Full 3D camera-relative Fly (`WASD` toward camera, `Space` up, `Shift`/`Ctrl`/`C` down), configurable `WalkSpeed`, `FlySpeed`, and `JumpPower`, God Mode, Invisible, Heal / Heal All, Teleport, Bring / Bring All, Freeze / Unfreeze, Kill, Smite (with lightning VFX), Kick, and Announcements.

## Combat & Physics

| Mechanic | Value |
| --- | --- |
| Base WalkSpeed | `16` (`1.55×` sprint toggle) |
| Jump Velocity / Gravity | `50` / `-196.2` |
| Max HP / Void Death | `100` HP / `Y < -260` |
| Slash | `12` dmg · `7.4` stud reach (`2.3` inner, `90°` arc) · `280 ms` cooldown · `90 ms` hit delay · knockback `14` · `+10` KO pts |
| Lunge (double-click / tap) | `22` dmg · `9.8` stud reach (`2.5` inner, `68.4°` arc) · `380 ms` cooldown · `75 ms` hit delay · knockback `26` · `+15` KO pts |
| Streak Bonus | `+5` per step (capped at `+25`) · `+150` bounty for KOing a `5+` streak |
| Passive Regen | `+8` HP/s after `3 s` without taking damage |
| Respawn Delay | `1.8 s` auto-respawn · `1.0 s` manual respawn cooldown |

## Controls

### Desktop
- `WASD` — Move (camera-relative in Fly mode)
- `Shift` — Toggle Run (`1.55×` speed); descend while flying
- `Space` — Jump; ascend while flying
- `Click` / `F` — Sword Slash (double-click / double-tap for Lunge)
- `Q` — Equip / Unequip Sword
- `V` / `Alt` — Toggle Shift Lock (over-the-shoulder mouse-aim reticle)
- `R` — Respawn
- `1` / `2` / `3` — Emotes (`Wave` / `Dance` / `Flip`)
- `Enter` — Open / send chat
- `Esc` — Close open panels / chat
- `G` — Toggle Fly *(admin only)*
- `Ctrl` / `C` — Descend while flying *(admin only)*

### Touch / Mobile
- Left virtual analog joystick — Move
- `RUN` / `JUMP` / `SLASH` buttons — Toggle sprint, jump, and attack

## Admin Commands

All commands work via the **Admin Powers** UI panel or chat slash commands for authenticated users in `ADMIN_USERNAMES`:

| Command | Effect |
| --- | --- |
| `/fly` | Toggle 3D Fly (`G` hotkey) |
| `/flyspeed <16–180>` | Set fly speed (default `56`; panel presets: `40`, `80`, `140`) |
| `/speed <4–120>` | Set walk speed (default `16`; panel presets: `16`, `32`, `56`, `90`) |
| `/jp <20–160>` (`/jumppower`) | Set jump power (default `50`; panel presets: `50`, `85`, `130`) |
| `/god` | Toggle God Mode (invincible + void immunity) |
| `/invis` (`/invisible`) | Toggle invisibility |
| `/heal [player\|all]` | Heal yourself, a player, or everyone to 100 HP |
| `/tp <player>` (`/goto`) | Teleport to a player |
| `/bring <player\|all>` | Bring a player or all players to you |
| `/freeze <player>` / `/unfreeze <player>` | Freeze or unfreeze a non-admin player |
| `/kill <player>` | KO a player |
| `/smite <player>` | Strike a player with smite VFX and KO them |
| `/kick <player>` | Kick a player from the server |
| `/announce <message>` | Broadcast a server-wide announcement (max 100 chars) |

## API Endpoints

The Node server hosts both static frontend files and REST endpoints (CORS enabled for separate frontend hosting such as GitHub Pages):

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/health` | Server health, player count, DB mode, and uptime |
| `POST` | `/api/register` | Create an account (`username` 3–18 chars, `password` min 6 chars) |
| `POST` | `/api/login` | Sign in and receive a 365-day sliding bearer token |
| `POST` | `/api/logout` | Invalidate the current session token |
| `GET` | `/api/me` | Fetch the authenticated user's profile and stats |
| `PUT` | `/api/skin` | Update and live-sync the authenticated user's R6 skin |
| `PUT` | `/api/prefs` | Save user preferences (`autoJumpMode`, `forceShowJoy`, `muted`, `camDist`) |
| `GET` | `/api/voice-config` | WebRTC STUN/TURN `iceServers` config for proximity voice chat |
| `GET` | `/api/leaderboard` | Top 50 all-time players sorted by score, KOs, streak, and deaths |
| `WS` | `/ws` | Real-time multiplayer WebSocket endpoint (16 KB max payload) |

## Environment Variables

Copy `.env.example` to `.env` and configure as needed:

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | HTTP and WebSocket port |
| `MAX_PLAYERS` | `24` | Maximum concurrent players in the arena |
| `MAX_CONNS_PER_IP` | `6` | Maximum WebSocket connections per IP |
| `TRUST_PROXY_HOPS` | `0` (`1` on Render) | Number of trusted reverse-proxy hops for `X-Forwarded-For` |
| `TURN_URL` / `TURN_URLS` | *(empty)* | Optional TURN relay URL(s) (comma-separated) for strict-NAT voice chat |
| `TURN_USERNAME` | *(empty)* | Optional TURN relay username |
| `TURN_CREDENTIAL` | *(empty)* | Optional TURN relay password/credential |
| `DATA_DIR` | `./data` | Directory for local JSON fallback (`cleave-data.json`) |
| `ADMIN_USERNAMES` | *(empty)* | Comma-separated usernames granted admin powers |
| `SUPABASE_URL` | *(empty)* | Supabase project URL for persistent Postgres storage |
| `SUPABASE_SERVICE_ROLE_KEY` | *(empty)* | Supabase `service_role` key (server-side only; never commit) |

## Project Structure

```text
cleave/
├── index.html                  # Client entry point with embedded SVG favicon
├── favicon.svg / favicon.ico   # Browser tab & search icons (+ 48/180/192/512 PNGs)
├── package.json                # Node.js server scripts and dependency (`ws`)
├── render.yaml                 # One-click Render deployment blueprint
├── supabase-schema.sql         # Idempotent Supabase schema, defaults, indexes & RLS
├── .env.example                # Environment variable template (no secrets)
├── src/
│   └── assets/
│       └── images/
├── server/
│   ├── server.js               # Static host, REST API, /health & WebSocket arena server
│   └── db.js                   # Supabase REST store + local JSON fallback
├── css/
│   └── style.css               # HUD, nameplates, leaderboard, chat bubbles, mobile controls
└── js/
    ├── audio.js                # Web Audio SFX manager + reverb
    ├── music.js                # Looping procedural OST engine (reads config/ost.json)
    ├── config.js               # Centralized loader for config/*.json & map JSON
    ├── textures.js             # Outward-popping 4×4 Roblox studs, stone tiles & spawn decal
    ├── rig.js                  # Procedural R6 rig, sword, face decal, accessories & animations
    ├── vfx.js                  # Slash smear, lunge streak, sparks, dust & smite FX
    ├── skybox.js               # 6-sided seamless CubeTexture skybox & PMREM reflections
    ├── ragdoll.js              # Verlet particle-and-constraint R6 death ragdoll physics
    ├── world.js                # Scene, lighting, Sunspire Keep map loader & mechanisms
    ├── physics.js              # Classic Roblox physics (-196.2 / 50 / 16), sprint, climb & 3D fly
    ├── camera.js               # Third-person camera with spring-arm collision & sprint FOV
    ├── combat.js               # Shared combat constants & floating damage numbers
    ├── postfx.js               # Zero-CDN bloom, ACES color grading & vignette
    ├── voice.js                # Zero-dependency WebRTC proximity voice chat
    ├── net.js                  # WebSocket client, interpolation, accounts, skins & admin sync
    └── main.js                 # UI/HUD, customization pickers, input binding & game loop
├── config/
│   ├── combat.json             # Single source of truth for slash/lunge tuning (client + server)
│   ├── cosmetics.json          # Weapon skin visuals and KO/streak unlock requirements
│   ├── graphics.json           # Fast / Balanced / High graphics presets
│   └── ost.json                # Procedural soundtrack chord progression & melody
└── maps/
    └── sunspire_keep.json      # Arena geometry, ladders, braziers, banners & pickups
```

## Running Locally

Requires Node.js `>= 18.0.0`.

```bash
cp .env.example .env
npm install
npm start
```

Open `http://localhost:3000` in two browser tabs to test multiplayer immediately. You can also run `npm run build` to syntax-check `server/server.js` and `server/db.js`.

## Supabase Setup

1. Run [`supabase-schema.sql`](supabase-schema.sql) in the Supabase SQL Editor (safe to re-run on an existing database; it aligns defaults, backfills missing `face`/`hat`/`back` skin fields and `prefs` keys, creates indexes, and locks tables down to `service_role` only).
2. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in your server environment (never commit real keys or `data/`).
3. If Supabase variables are not set, the server stores accounts locally in `DATA_DIR/cleave-data.json` (gitignored).

## Hosting: GitHub Pages (Frontend) + Node.js Backend

GitHub Pages only serves static files, so deploy `server/server.js` to a Node host:

1. **Render**: Push this repo to GitHub, go to Render → **New → Blueprint** (`render.yaml` is included), and provide `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and optionally `ADMIN_USERNAMES`.
2. **Connect GitHub Pages**: Point your client to `wss://cleave-wxr9.onrender.com/ws` via `window.CLEAVE_DEFAULT_SERVER_URL` in `js/net.js`, `?server=wss://cleave-wxr9.onrender.com/ws`, or the in-game **Menu → Server URL** box.
