// Cleave Multiplayer Server (Node.js + ws)
// - Serves static client files (http://localhost:3000)
// - REST API for accounts, custom R6 skins, and permanent all-time leaderboard (CORS enabled for GitHub Pages)
// - 20 Hz WebSocket arena with server-validated PvP sword combat, KO/streak scoring, and room isolation

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const { Store, DEFAULT_SKIN, sanitizeSkin, sanitizePrefs, isUsernameAdmin } = require('./db');

const PORT = parseInt(process.env.PORT || '3000', 10);
const MAX_PLAYERS = parseInt(process.env.MAX_PLAYERS || '24', 10);
const MAX_CONNS_PER_IP = parseInt(process.env.MAX_CONNS_PER_IP || '6', 10);
const TRUST_PROXY_HOPS = process.env.TRUST_PROXY_HOPS !== undefined && process.env.TRUST_PROXY_HOPS !== ''
  ? Math.max(0, parseInt(process.env.TRUST_PROXY_HOPS, 10) || 0)
  : (process.env.RENDER ? 1 : 0);
const ROOT_DIR = path.resolve(__dirname, '..');
const COMBAT_CONFIG_FILE = path.join(ROOT_DIR, 'config', 'combat.json');
const SERVER_START_MS = Date.now();

const store = new Store();

const DEFAULT_COMBAT = {
  SLASH: { reach: 7.4, innerReach: 2.3, arcCos: Math.cos(Math.PI * 0.50), damage: 12, knock: 14, cooldownMs: 280, hitDelayMs: 90, hitWindowMs: 105, koPoints: 10 },
  LUNGE: { reach: 9.8, innerReach: 2.5, arcCos: Math.cos(Math.PI * 0.38), damage: 22, knock: 26, cooldownMs: 380, hitDelayMs: 75, hitWindowMs: 135, koPoints: 15 },
  STREAK_BONUS_STEP: 5,
  STREAK_BONUS_CAP: 25,
  BOUNTY_STREAK_MIN: 5,
  BOUNTY_BONUS_POINTS: 150,
  REGEN_DELAY_MS: 3000,
  REGEN_PER_SEC: 8,
  RESPAWN_DELAY_MS: 1800,
  MANUAL_RESPAWN_COOLDOWN_MS: 1000,
  MAX_HP: 100,
  VOID_Y: -260
};

function loadCombatConfig() {
  const cfg = {
    SLASH: Object.assign({}, DEFAULT_COMBAT.SLASH),
    LUNGE: Object.assign({}, DEFAULT_COMBAT.LUNGE),
    STREAK_BONUS_STEP: DEFAULT_COMBAT.STREAK_BONUS_STEP,
    STREAK_BONUS_CAP: DEFAULT_COMBAT.STREAK_BONUS_CAP,
    BOUNTY_STREAK_MIN: DEFAULT_COMBAT.BOUNTY_STREAK_MIN,
    BOUNTY_BONUS_POINTS: DEFAULT_COMBAT.BOUNTY_BONUS_POINTS,
    REGEN_DELAY_MS: DEFAULT_COMBAT.REGEN_DELAY_MS,
    REGEN_PER_SEC: DEFAULT_COMBAT.REGEN_PER_SEC,
    RESPAWN_DELAY_MS: DEFAULT_COMBAT.RESPAWN_DELAY_MS,
    MANUAL_RESPAWN_COOLDOWN_MS: DEFAULT_COMBAT.MANUAL_RESPAWN_COOLDOWN_MS,
    MAX_HP: DEFAULT_COMBAT.MAX_HP,
    VOID_Y: DEFAULT_COMBAT.VOID_Y
  };
  try {
    const raw = JSON.parse(fs.readFileSync(COMBAT_CONFIG_FILE, 'utf8'));
    if (raw && typeof raw === 'object') {
      if (Number.isFinite(raw.slashHitMs)) cfg.SLASH.hitDelayMs = raw.slashHitMs;
      if (Number.isFinite(raw.lungeHitMs)) cfg.LUNGE.hitDelayMs = raw.lungeHitMs;
      if (Number.isFinite(raw.slashCooldownS)) cfg.SLASH.cooldownMs = Math.round(raw.slashCooldownS * 1000);
      if (Number.isFinite(raw.lungeCooldownS)) cfg.LUNGE.cooldownMs = Math.round(raw.lungeCooldownS * 1000);
      if (raw.slash && typeof raw.slash === 'object') {
        if (Number.isFinite(raw.slash.reach)) cfg.SLASH.reach = raw.slash.reach;
        if (Number.isFinite(raw.slash.innerReach)) cfg.SLASH.innerReach = raw.slash.innerReach;
        if (Number.isFinite(raw.slash.arcDeg)) cfg.SLASH.arcCos = Math.cos((raw.slash.arcDeg * Math.PI) / 180);
        if (Number.isFinite(raw.slash.damage)) cfg.SLASH.damage = raw.slash.damage;
      }
      if (raw.lunge && typeof raw.lunge === 'object') {
        if (Number.isFinite(raw.lunge.reach)) cfg.LUNGE.reach = raw.lunge.reach;
        if (Number.isFinite(raw.lunge.innerReach)) cfg.LUNGE.innerReach = raw.lunge.innerReach;
        if (Number.isFinite(raw.lunge.arcDeg)) cfg.LUNGE.arcCos = Math.cos((raw.lunge.arcDeg * Math.PI) / 180);
        if (Number.isFinite(raw.lunge.damage)) cfg.LUNGE.damage = raw.lunge.damage;
      }
    }
  } catch (err) {
    console.warn('[COMBAT] Using default combat config:', err.message);
  }
  return cfg;
}

const COMBAT = loadCombatConfig();

const VALID_EMOTES = new Set(['wave', 'dance', 'flip', 'point', 'salute']);

const SPAWN_POINTS = [
  { x: 0, y: 0, z: -18, yaw: 0 },
  { x: 18, y: 0, z: 0, yaw: -Math.PI / 2 },
  { x: 0, y: 0, z: 18, yaw: Math.PI },
  { x: -18, y: 0, z: 0, yaw: Math.PI / 2 },
  { x: 12, y: 0, z: -12, yaw: -Math.PI / 4 },
  { x: -12, y: 0, z: 12, yaw: (3 * Math.PI) / 4 }
];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.md': 'text/plain; charset=utf-8'
};

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS'
  });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req, maxBytes = 16384) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let settled = false;
    req.on('data', chunk => {
      if (settled) return;
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        settled = true;
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      if (totalBytes === 0) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch (_) { reject(new Error('Invalid JSON')); }
    });
    req.on('error', err => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function getBearerToken(req) {
  const h = req.headers.authorization || '';
  if (h.startsWith('Bearer ')) return h.slice(7).trim();
  return '';
}

function getClientIp(req) {
  if (TRUST_PROXY_HOPS > 0) {
    const fwd = req.headers && req.headers['x-forwarded-for'];
    if (typeof fwd === 'string' && fwd.trim()) {
      const parts = fwd.split(',').map(s => s.trim()).filter(Boolean);
      if (parts.length > 0) {
        return parts[Math.max(0, parts.length - TRUST_PROXY_HOPS)];
      }
    }
  }
  return (req.socket && req.socket.remoteAddress) ? req.socket.remoteAddress : 'unknown';
}

const RATE_LIMITS = new Map();
function isRateLimited(req, key, limit = 20, windowMs = 60 * 1000) {
  const ip = getClientIp(req);
  const bucketKey = `${key}:${ip}`;
  const now = Date.now();
  let bucket = RATE_LIMITS.get(bucketKey);
  if (!bucket || now >= bucket.resetAt) {
    bucket = { count: 0, resetAt: now + windowMs };
    RATE_LIMITS.set(bucketKey, bucket);
  }
  bucket.count += 1;
  return bucket.count > limit;
}

setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of RATE_LIMITS) {
    if (now >= bucket.resetAt) RATE_LIMITS.delete(key);
  }
}, 60 * 1000).unref();

// ---------------- HTTP Server (REST API + Static Files + /health) ----------------
const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/health') {
    return sendJson(res, 200, {
      ok: true,
      players: players.size,
      maxPlayers: MAX_PLAYERS,
      accounts: Object.keys(store.data.users).length,
      db: store.mode,
      uptimeSec: Math.floor((Date.now() - SERVER_START_MS) / 1000)
    });
  }

  // ---- Account & Leaderboard REST API ----
  if (urlPath === '/api/register' && req.method === 'POST') {
    if (isRateLimited(req, 'register', 10)) {
      return sendJson(res, 429, { error: 'Too many registration attempts. Try again later.' });
    }
    try {
      const body = await readJsonBody(req);
      const out = await store.register(body.username, body.password, body.skin);
      if (!out.ok) return sendJson(res, 400, { error: out.error });
      broadcastGlobalLeaderboard();
      return sendJson(res, 201, { token: out.token, user: out.user });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (urlPath === '/api/login' && req.method === 'POST') {
    if (isRateLimited(req, 'login', 20)) {
      return sendJson(res, 429, { error: 'Too many login attempts. Try again later.' });
    }
    try {
      const body = await readJsonBody(req);
      const out = await store.login(body.username, body.password);
      if (!out.ok) return sendJson(res, 401, { error: out.error });
      return sendJson(res, 200, { token: out.token, user: out.user });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (urlPath === '/api/logout' && req.method === 'POST') {
    store.logout(getBearerToken(req));
    return sendJson(res, 200, { ok: true });
  }

  if (urlPath === '/api/me' && req.method === 'GET') {
    const user = store.getUserByToken(getBearerToken(req));
    if (!user) return sendJson(res, 401, { error: 'Not signed in.' });
    return sendJson(res, 200, { user: store.publicUser(user) });
  }

  if (urlPath === '/api/skin' && req.method === 'PUT') {
    const user = store.getUserByToken(getBearerToken(req));
    if (!user) return sendJson(res, 401, { error: 'Sign in to save your skin permanently.' });
    try {
      const body = await readJsonBody(req);
      const updated = store.updateSkin(user.id, body.skin);
      // Reflect skin immediately for this player if currently connected in the arena
      for (const p of players.values()) {
        if (p.accountId === user.id) {
          p.skin = updated.skin;
          broadcast({ t: 'profile', id: p.id, name: p.name, skin: p.skin, isGuest: false, isAdmin: Boolean(p.isAdmin) }, null, p.room);
        }
      }
      broadcastGlobalLeaderboard();
      return sendJson(res, 200, { user: updated });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (urlPath === '/api/prefs' && req.method === 'PUT') {
    const user = store.getUserByToken(getBearerToken(req));
    if (!user) return sendJson(res, 401, { error: 'Sign in to save preferences.' });
    try {
      const body = await readJsonBody(req);
      const updated = store.updatePrefs(user.id, body.prefs);
      return sendJson(res, 200, { user: updated });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (urlPath === '/api/leaderboard' && req.method === 'GET') {
    return sendJson(res, 200, { board: store.getLeaderboard(50) });
  }

  if (urlPath === '/api/voice-config' && req.method === 'GET') {
    const iceServers = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ];
    const rawTurn = String(process.env.TURN_URLS || process.env.TURN_URL || '').trim();
    if (rawTurn) {
      const urls = rawTurn.split(',').map(s => s.trim()).filter(Boolean);
      if (urls.length > 0) {
        const entry = { urls: urls.length === 1 ? urls[0] : urls };
        if (process.env.TURN_USERNAME) entry.username = String(process.env.TURN_USERNAME).trim();
        if (process.env.TURN_CREDENTIAL) entry.credential = String(process.env.TURN_CREDENTIAL).trim();
        iceServers.push(entry);
      }
    }
    return sendJson(res, 200, { iceServers, hasTurn: iceServers.length > 2 });
  }

  // ---- Static Frontend Hosting ----
  let rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  rel = path.normalize(rel).replace(/^(\.\.(\/|\\|$))+/, '');
  const segments = rel.split(/[\\/]+/);
  const hasDotSegment = segments.some(s => s.startsWith('.'));
  const blockedRoot = ['server', 'data', 'node_modules', 'package.json', 'package-lock.json', 'bun.lock', 'render.yaml', 'supabase-schema.sql', 'README.md'];
  if (hasDotSegment || blockedRoot.includes(segments[0])) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  const filePath = path.resolve(ROOT_DIR, rel);
  if (!filePath.startsWith(ROOT_DIR + path.sep)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff'
    });
    fs.createReadStream(filePath).pipe(res);
  });
});

// ---------------- WebSocket Multiplayer Arena ----------------
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });

/** @type {Map<string, object>} */
const players = new Map();

function sanitizeName(raw) {
  const s = String(raw || '').replace(/[^\w\s-]/g, '').trim().slice(0, 18);
  return s || ('Guest' + Math.floor(100 + Math.random() * 900));
}

function clampNum(v, min, max, fallback = 0) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function pickSpawn() {
  return SPAWN_POINTS[Math.floor(Math.random() * SPAWN_POINTS.length)];
}

function send(ws, msg) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
}

function sanitizeRoom(raw) {
  const r = String(raw || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 16);
  return r || 'public';
}

function broadcast(msg, excludeId = null, roomFilter = null) {
  const payload = JSON.stringify(msg);
  for (const [id, p] of players) {
    if (id === excludeId) continue;
    if (roomFilter && p.room !== roomFilter) continue;
    if (p.ws.readyState === 1) p.ws.send(payload);
  }
}

function serializePlayer(p, viewer = null) {
  const maskPos = Boolean(p.invisible) && Boolean(viewer) && viewer.id !== p.id && !viewer.isAdmin;
  return {
    id: p.id,
    accountId: p.accountId || null,
    isGuest: !p.accountId,
    isAdmin: Boolean(p.isAdmin),
    flying: Boolean(p.flying),
    godMode: Boolean(p.godMode),
    invisible: Boolean(p.invisible),
    frozen: Boolean(p.frozen),
    name: p.name,
    skin: p.skin,
    x: maskPos ? 0 : Number(p.x.toFixed(2)),
    y: maskPos ? -999 : Number(p.y.toFixed(2)),
    z: maskPos ? 0 : Number(p.z.toFixed(2)),
    vx: maskPos ? 0 : Number(p.vx.toFixed(2)),
    vy: maskPos ? 0 : Number(p.vy.toFixed(2)),
    vz: maskPos ? 0 : Number(p.vz.toFixed(2)),
    yaw: maskPos ? 0 : Number(p.yaw.toFixed(3)),
    hp: Math.ceil(p.hp),
    maxHp: COMBAT.MAX_HP,
    score: p.score,
    kos: p.kos,
    deaths: p.deaths,
    streak: p.streak,
    grounded: p.grounded,
    climbing: p.climbing,
    swordEquipped: p.swordEquipped,
    room: p.room,
    voiceSpeaking: Boolean(p.voiceSpeaking),
    emote: p.emote,
    alive: p.alive
  };
}

function sendLiveLeaderboard(roomFilter = null) {
  const rooms = roomFilter
    ? [roomFilter]
    : Array.from(new Set(Array.from(players.values()).map(p => p.room)));

  for (const room of rooms) {
    const board = Array.from(players.values())
      .filter(p => p.room === room)
      .map(p => ({
        id: p.id,
        name: p.name,
        isGuest: !p.accountId,
        isAdmin: Boolean(p.isAdmin),
        score: p.score,
        kos: p.kos,
        deaths: p.deaths,
        streak: p.streak,
        torso: p.skin.torso,
        head: p.skin.head
      }))
      .sort((a, b) => (b.score - a.score) || (b.kos - a.kos) || (b.streak - a.streak) || (a.deaths - b.deaths))
      .slice(0, 16);
    broadcast({ t: 'leaderboard', board }, null, room);
  }
}

function broadcastGlobalLeaderboard() {
  broadcast({ t: 'global_leaderboard', board: store.getLeaderboard(50) });
}

function sendRoomWelcomeList(targetPlayer) {
  const roomPlayers = Array.from(players.values())
    .filter(other => other.room === targetPlayer.room)
    .map(other => serializePlayer(other, targetPlayer));
  send(targetPlayer.ws, {
    t: 'welcome',
    id: targetPlayer.id,
    serverTimeSec: (Date.now() - SERVER_START_MS) / 1000,
    self: serializePlayer(targetPlayer, targetPlayer),
    players: roomPlayers,
    globalBoard: store.getLeaderboard(50)
  });
}

function sendAdminState(tgt) {
  send(tgt.ws, {
    t: 'admin_state',
    flying: tgt.flying,
    flySpeed: tgt.flySpeed,
    jumpPower: tgt.jumpPower,
    invisible: tgt.invisible,
    frozen: tgt.frozen,
    godMode: tgt.godMode,
    walkSpeed: tgt.walkSpeed
  });
}

function teleportPlayer(tgt, x, y, z) {
  const nowTp = Date.now();
  tgt.x = x; tgt.y = y; tgt.z = z;
  tgt.vx = 0; tgt.vy = 0; tgt.vz = 0;
  tgt.kbGraceUntil = nowTp + 900;
  tgt.lastStateMs = nowTp;
  tgt.lastStateX = x; tgt.lastStateY = y; tgt.lastStateZ = z;
  send(tgt.ws, { t: 'respawn', id: tgt.id, x, y, z, yaw: tgt.yaw, hp: tgt.hp });
}

function findPlayerInRoom(query, room) {
  if (!query) return null;
  const lq = String(query).toLowerCase();
  for (const other of players.values()) {
    if (other.room !== room) continue;
    if (other.name.toLowerCase() === lq || other.name.toLowerCase().startsWith(lq)) return other;
  }
  return null;
}

function executeAdminCommand(actor, cmd, opts = {}) {
  const ws = actor.ws;
  const target = opts.target || null;
  const rawArg = opts.arg !== undefined ? opts.arg : '';
  const argLower = String(rawArg).toLowerCase();
  const announceText = String(opts.text || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 100);
  const silent = Boolean(opts.silent);
  const say = (text) => { if (!silent) send(ws, { t: 'system', text }); };

  switch (cmd) {
    case 'fly':
      actor.flying = opts.value !== undefined ? Boolean(opts.value) : !actor.flying;
      sendAdminState(actor);
      say(actor.flying ? 'Fly ON (WASD toward camera, Space up, Shift/Ctrl/C down).' : 'Fly OFF.');
      return true;
    case 'flyspeed':
      actor.flySpeed = clampNum(opts.value !== undefined ? opts.value : rawArg, 16, 180, 56);
      sendAdminState(actor);
      say(`FlySpeed set to ${actor.flySpeed}.`);
      return true;
    case 'god':
      actor.godMode = opts.value !== undefined ? Boolean(opts.value) : !actor.godMode;
      sendAdminState(actor);
      say(actor.godMode ? 'God mode ON (invincible + void immunity).' : 'God mode OFF.');
      return true;
    case 'invis':
    case 'invisible':
      actor.invisible = opts.value !== undefined ? Boolean(opts.value) : !actor.invisible;
      sendAdminState(actor);
      say(actor.invisible ? 'Invisible ON.' : 'Invisible OFF.');
      return true;
    case 'heal':
      if (argLower === 'all' || opts.all) {
        for (const other of players.values()) {
          if (other.room === actor.room) other.hp = COMBAT.MAX_HP;
        }
        broadcast({ t: 'system', text: `${actor.name} healed everyone to 100 HP.` }, null, actor.room);
      } else if (rawArg && !target) {
        say(`Player "${rawArg}" not found.`);
      } else if (target) {
        target.hp = COMBAT.MAX_HP;
        say(`Healed ${target.name} to 100 HP.`);
      } else {
        actor.hp = COMBAT.MAX_HP;
        say('Healed to 100 HP.');
      }
      return true;
    case 'speed':
      actor.walkSpeed = clampNum(opts.value !== undefined ? opts.value : rawArg, 4, 120, 16);
      sendAdminState(actor);
      say(`WalkSpeed set to ${actor.walkSpeed}.`);
      return true;
    case 'jumppower':
    case 'jp':
      actor.jumpPower = clampNum(opts.value !== undefined ? opts.value : rawArg, 20, 160, 50);
      sendAdminState(actor);
      say(`JumpPower set to ${actor.jumpPower}.`);
      return true;
    case 'tp':
    case 'goto':
      if (!target) { say(`Player "${rawArg}" not found.`); return true; }
      teleportPlayer(actor, target.x, target.y + 1, target.z + 3);
      say(`Teleported to ${target.name}.`);
      return true;
    case 'bring':
      if (argLower === 'all' || opts.all) {
        let i = 0;
        for (const other of players.values()) {
          if (other.id === actor.id || other.room !== actor.room) continue;
          const ang = (i++ * 1.1);
          teleportPlayer(other, actor.x + Math.cos(ang) * 4.5, actor.y + 1, actor.z + Math.sin(ang) * 4.5);
        }
        broadcast({ t: 'system', text: `${actor.name} brought all players.` }, null, actor.room);
      } else if (!target || target.id === actor.id) {
        say(`Cannot bring "${rawArg}".`);
      } else {
        teleportPlayer(target, actor.x + 2, actor.y + 1, actor.z + 2);
        say(`Brought ${target.name}.`);
      }
      return true;
    case 'freeze':
      if (!target || target.isAdmin) { say(`Cannot freeze "${rawArg}".`); return true; }
      target.frozen = opts.toggle ? !target.frozen : true;
      sendAdminState(target);
      broadcast({ t: 'system', text: `${target.name} was ${target.frozen ? 'frozen' : 'unfrozen'} by ${actor.name}.` }, null, actor.room);
      return true;
    case 'unfreeze':
      if (!target) { say(`Player "${rawArg}" not found.`); return true; }
      target.frozen = false;
      sendAdminState(target);
      broadcast({ t: 'system', text: `${target.name} was unfrozen by ${actor.name}.` }, null, actor.room);
      return true;
    case 'kill':
      if (!target) { say(`Player "${rawArg}" not found.`); return true; }
      handleKO(target, actor, 'admin');
      broadcast({ t: 'system', text: `${actor.name} KO'd ${target.name}.` }, null, actor.room);
      return true;
    case 'kick':
      if (!target || target.id === actor.id) { say(`Cannot kick "${rawArg}".`); return true; }
      send(target.ws, { t: 'error', message: `Kicked by admin ${actor.name}.` });
      target.ws.close(4000, 'Kicked by admin');
      broadcast({ t: 'system', text: `${target.name} was kicked by ${actor.name}.` }, null, actor.room);
      return true;
    case 'smite':
      if (!target) { say(`Player "${rawArg}" not found.`); return true; }
      broadcast({ t: 'smite_fx', x: target.x, y: target.y, z: target.z }, null, actor.room);
      handleKO(target, actor, 'smite');
      broadcast({ t: 'system', text: `${actor.name} smote ${target.name}!` }, null, actor.room);
      return true;
    case 'announce':
      if (!announceText) return true;
      broadcast({ t: 'announce', text: announceText, from: actor.name });
      broadcast({ t: 'system', text: `[ADMIN ${actor.name}]: ${announceText}` });
      return true;
    default:
      return false;
  }
}

function handleKO(victim, killer, reason) {
  if (!victim.alive) return;
  victim.alive = false;
  victim.hp = 0;
  victim.deaths += 1;
  const victimWasStreak = victim.streak || 0;
  victim.streak = 0;
  victim.respawnAt = Date.now() + COMBAT.RESPAWN_DELAY_MS;

  if (victim.accountId) {
    const updatedVictim = store.recordDeath(victim.accountId);
    if (updatedVictim) send(victim.ws, { t: 'account_update', user: updatedVictim });
    broadcastGlobalLeaderboard();
  }

  let awarded = 0;
  let bountyClaimed = 0;
  if (killer && killer.id !== victim.id) {
    killer.kos += 1;
    killer.streak += 1;
    const base = reason === 'lunge' ? COMBAT.LUNGE.koPoints : COMBAT.SLASH.koPoints;
    const bonus = Math.min(COMBAT.STREAK_BONUS_CAP, Math.max(0, killer.streak - 1) * COMBAT.STREAK_BONUS_STEP);
    bountyClaimed = victimWasStreak >= COMBAT.BOUNTY_STREAK_MIN ? COMBAT.BOUNTY_BONUS_POINTS : 0;
    awarded = base + bonus + bountyClaimed;
    killer.score += awarded; // Live session score stays comparable against guests
    if (killer.accountId) {
      const updated = store.recordKO(killer.accountId, awarded, killer.streak);
      if (updated) {
        send(killer.ws, { t: 'account_update', user: updated });
      }
    }
  }

  broadcast({
    t: 'ko',
    victimId: victim.id,
    victimName: victim.name,
    killerId: killer ? killer.id : null,
    killerName: killer ? killer.name : null,
    awarded,
    bountyClaimed,
    killerStreak: killer ? killer.streak : 0,
    reason: reason || 'sword'
  }, null, victim.room);
  sendLiveLeaderboard(victim.room);
  if (killer && killer.accountId) broadcastGlobalLeaderboard();
}

function respawnPlayer(p) {
  const sp = pickSpawn();
  const now = Date.now();
  p.x = sp.x; p.y = sp.y; p.z = sp.z;
  p.vx = 0; p.vy = 0; p.vz = 0;
  p.yaw = sp.yaw;
  p.hp = COMBAT.MAX_HP;
  p.alive = true;
  p.pendingAttack = null;
  p.lastAttackerId = null;
  p.lastHurtMs = 0;
  p.respawnAt = 0;
  p.lastRespawnMs = now;
  p.kbGraceUntil = now + 900;
  p.lastStateMs = now;
  p.lastStateX = p.x;
  p.lastStateY = p.y;
  p.lastStateZ = p.z;
  broadcast({ t: 'respawn', id: p.id, x: p.x, y: p.y, z: p.z, yaw: p.yaw, hp: p.hp }, null, p.room);
}

function resolvePendingAttackHits(attacker) {
  const atk = attacker.pendingAttack;
  if (!atk) return;
  const now = Date.now();
  if (!attacker.alive || !attacker.swordEquipped || attacker.climbing) {
    attacker.pendingAttack = null;
    return;
  }
  const spec = atk.kind === 'lunge' ? COMBAT.LUNGE : COMBAT.SLASH;
  const yaw = Number.isFinite(attacker.yaw) ? attacker.yaw : atk.yaw;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const targetRadius = 1.15; // R6 torso/arm capsule padding

  for (const target of players.values()) {
    if (target.id === attacker.id || target.room !== attacker.room || !target.alive || target.godMode) continue;
    if (atk.hitTargets.has(target.id)) continue;

    const dx = target.x - attacker.x;
    const dz = target.z - attacker.z;
    const dist = Math.hypot(dx, dz);
    if (dist > spec.reach + targetRadius) continue;

    // Proper 3D R6 vertical capsule overlap (feet=y, head≈y+5.2) with generous sword swing height
    if (target.y + 5.2 < attacker.y - 1.5 || target.y > attacker.y + 6.2) continue;

    // Point-blank torso overlap always connects (fixes zero-distance & hugging whiff bugs)
    const inArc = dist <= spec.innerReach || ((dx * fx + dz * fz) / Math.max(dist, 1e-4)) >= spec.arcCos;
    if (!inArc) continue;

    atk.hitTargets.add(target.id);

    // Parry or active Sword Clash: negate damage, metallic spark burst & mutual pushback!
    const isParry = target.parryUntil && target.parryUntil > now;
    const isClash = Boolean(target.pendingAttack && target.pendingAttack.hitEndMs >= now && !isParry);
    if (isParry || isClash) {
      target.parryUntil = 0;
      target.kbGraceUntil = now + 700;
      attacker.kbGraceUntil = now + 700;
      if (isClash && target.pendingAttack) target.pendingAttack = null;
      attacker.pendingAttack = null;
      const nx = dist > 0.05 ? dx / dist : fx;
      const nz = dist > 0.05 ? dz / dist : fz;
      broadcast({
        t: 'clash',
        attackerId: attacker.id,
        targetId: target.id,
        kind: isParry ? 'parry' : 'clash',
        x: Number(((attacker.x + target.x) * 0.5).toFixed(2)),
        y: Number(((attacker.y + target.y) * 0.5 + 3.0).toFixed(2)),
        z: Number(((attacker.z + target.z) * 0.5).toFixed(2)),
        kbX: Number((nx * 26).toFixed(2)),
        kbZ: Number((nz * 26).toFixed(2))
      }, null, attacker.room);
      break;
    }

    target.hp = Math.max(0, target.hp - spec.damage);
    target.lastHurtMs = now;
    target.lastAttackerId = attacker.id;
    target.kbGraceUntil = now + 900;

    broadcast({
      t: 'hit',
      attackerId: attacker.id,
      targetId: target.id,
      dmg: spec.damage,
      crit: atk.kind === 'lunge',
      hp: Math.ceil(target.hp),
      kbX: Number((fx * spec.knock).toFixed(2)),
      kbZ: Number((fz * spec.knock).toFixed(2))
    }, null, attacker.room);

    if (target.hp <= 0) {
      handleKO(target, attacker, atk.kind);
    }
  }

  if (now >= atk.hitEndMs) {
    attacker.pendingAttack = null;
  }
}

function queueServerAttack(attacker, kind, yawOverride) {
  const now = Date.now();
  if (!attacker.alive || !attacker.swordEquipped || attacker.climbing) return;
  const atkKind = kind === 'lunge' ? 'lunge' : 'slash';
  const spec = atkKind === 'lunge' ? COMBAT.LUNGE : COMBAT.SLASH;
  if (now - attacker.lastAttackMs < spec.cooldownMs) return;
  attacker.lastAttackMs = now;

  const yaw = clampNum(yawOverride, -100, 100, attacker.yaw);
  attacker.yaw = yaw;
  if (atkKind === 'lunge') attacker.kbGraceUntil = now + 900;

  attacker.pendingAttack = { kind: atkKind, yaw, hitAtMs: now + spec.hitDelayMs, hitEndMs: now + spec.hitDelayMs + spec.hitWindowMs, hitTargets: new Set() };

  broadcast({
    t: 'attack',
    id: attacker.id,
    kind: atkKind,
    comboStep: attacker.comboStep,
    yaw
  }, attacker.id, attacker.room);
}

function removePlayer(id) {
  const p = players.get(id);
  if (!p) return;
  if (p.voiceActive) {
    p.voiceActive = false;
    p.voiceSpeaking = false;
    broadcast({ t: 'vc_leave', id }, id, p.room);
  }
  p.pendingAttack = null;
  players.delete(id);
  broadcast({ t: 'leave', id }, null, p.room);
  sendLiveLeaderboard(p.room);
}

wss.on('connection', (ws, req) => {
  const ip = getClientIp(req);
  let ipCount = 0;
  for (const existing of players.values()) {
    if (existing.ip === ip) ipCount += 1;
  }
  if (ipCount >= MAX_CONNS_PER_IP) {
    send(ws, { t: 'error', message: 'Too many connections from this IP.' });
    ws.close(1013, 'Too many connections');
    return;
  }
  if (players.size >= MAX_PLAYERS) {
    send(ws, { t: 'error', message: 'Arena is full (' + MAX_PLAYERS + ' players).' });
    ws.close(1013, 'Server full');
    return;
  }

  const id = crypto.randomUUID().slice(0, 8);
  const sp = pickSpawn();
  const p = {
    id,
    ip,
    ws,
    accountId: null,
    isAdmin: false,
    flying: false,
    flySpeed: 56,
    jumpPower: 50,
    invisible: false,
    frozen: false,
    godMode: false,
    walkSpeed: 16,
    lastChatMs: 0,
    lastRespawnMs: 0,
    kbGraceUntil: 0,
    room: 'public',
    parryUntil: 0,
    lastParryMs: 0,
    voiceActive: false,
    voiceSpeaking: false,
    pendingAttack: null,
    name: 'Guest-' + id.slice(0, 4).toUpperCase(),
    skin: sanitizeSkin(DEFAULT_SKIN, DEFAULT_SKIN, null),
    x: sp.x, y: sp.y, z: sp.z,
    vx: 0, vy: 0, vz: 0,
    yaw: sp.yaw,
    hp: COMBAT.MAX_HP,
    score: 0, kos: 0, deaths: 0, streak: 0,
    grounded: true,
    climbing: false,
    swordEquipped: true,
    emote: null,
    comboStep: 0,
    alive: true,
    lastAttackMs: 0,
    lastHurtMs: 0,
    lastAttackerId: null,
    respawnAt: 0,
    lastSeenMs: Date.now(),
    lastStateMs: Date.now(),
    lastStateX: sp.x,
    lastStateY: sp.y,
    lastStateZ: sp.z
  };

  players.set(id, p);

  sendRoomWelcomeList(p);
  broadcast({ t: 'join', player: serializePlayer(p, { id: null, isAdmin: false }) }, id, p.room);
  sendLiveLeaderboard(p.room);

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch (_) { return; }
    if (!msg || typeof msg !== 'object') return;
    p.lastSeenMs = Date.now();

    switch (msg.t) {
      case 'hello': {
        const prevRoom = p.room;
        if (msg.token) {
          const user = store.getUserByToken(msg.token);
          if (user) {
            // Kick any older arena socket already signed into the same account
            for (const other of players.values()) {
              if (other.id !== p.id && other.accountId === user.id) {
                send(other.ws, { t: 'error', message: 'Signed in from another tab.' });
                other.ws.close(4001, 'Signed in from another tab');
              }
            }
            p.accountId = user.id;
            p.isAdmin = isUsernameAdmin(user.username);
            p.name = user.username;
            p.skin = sanitizeSkin(user.skin, DEFAULT_SKIN, { kos: user.kos || 0, bestStreak: user.bestStreak || 0 });
            send(ws, { t: 'account_update', user: store.publicUser(user) });
          } else {
            p.accountId = null;
            p.isAdmin = false;
          }
        }
        if (!p.accountId) {
          p.name = 'Guest-' + p.id.slice(0, 4).toUpperCase();
          p.isAdmin = false;
          if (msg.skin !== undefined) p.skin = sanitizeSkin(msg.skin, p.skin, null);
        }
        if (msg.room !== undefined) p.room = sanitizeRoom(msg.room);
        if (p.room !== prevRoom) {
          if (p.voiceActive) {
            p.voiceActive = false;
            p.voiceSpeaking = false;
            broadcast({ t: 'vc_leave', id: p.id }, p.id, prevRoom);
          }
          broadcast({ t: 'leave', id: p.id }, p.id, prevRoom);
          broadcast({ t: 'join', player: serializePlayer(p, { id: null, isAdmin: false }) }, p.id, p.room);
          sendRoomWelcomeList(p);
          sendLiveLeaderboard(prevRoom);
          sendLiveLeaderboard(p.room);
        } else {
          broadcast({ t: 'profile', id: p.id, name: p.name, skin: p.skin, isGuest: !p.accountId, isAdmin: Boolean(p.isAdmin) }, null, p.room);
          sendLiveLeaderboard(p.room);
        }
        break;
      }
      case 'skin': {
        if (p.accountId) {
          const updated = store.updateSkin(p.accountId, msg.skin);
          if (updated) {
            p.skin = updated.skin;
            send(ws, { t: 'account_update', user: updated });
          }
          broadcastGlobalLeaderboard();
        } else {
          p.skin = sanitizeSkin(msg.skin, p.skin, null);
        }
        broadcast({ t: 'profile', id: p.id, name: p.name, skin: p.skin, isGuest: !p.accountId, isAdmin: Boolean(p.isAdmin) }, null, p.room);
        break;
      }
      case 'logout': {
        p.accountId = null;
        p.isAdmin = false;
        p.flying = false;
        p.flySpeed = 56;
        p.jumpPower = 50;
        p.invisible = false;
        p.frozen = false;
        p.godMode = false;
        p.walkSpeed = 16;
        p.pendingAttack = null;
        p.score = 0; p.kos = 0; p.deaths = 0; p.streak = 0;
        p.name = 'Guest-' + p.id.slice(0, 4).toUpperCase();
        p.skin = sanitizeSkin(p.skin, DEFAULT_SKIN, null);
        broadcast({ t: 'profile', id: p.id, name: p.name, skin: p.skin, isGuest: true, isAdmin: false }, null, p.room);
        sendLiveLeaderboard(p.room);
        break;
      }
      case 'state': {
        if (!p.alive) return;
        if (p.frozen && !p.isAdmin) {
          send(ws, { t: 'correct', x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0 });
          break;
        }
        const nextX = clampNum(msg.x, -400, 400, p.x);
        const nextY = clampNum(msg.y, -400, 400, p.y);
        const nextZ = clampNum(msg.z, -400, 400, p.z);
        const now = Date.now();
        const elapsed = Math.max(0.05, Math.min(0.4, (now - p.lastStateMs) / 1000));
        const horizontalDistance = Math.hypot(nextX - p.lastStateX, nextZ - p.lastStateZ);
        const verticalDistance = Math.abs(nextY - p.lastStateY);
        const inGrace = now < p.kbGraceUntil;
        const maxHorizontalSpeed = p.walkSpeed * 1.55 + (inGrace ? 65 : 20);
        const maxVerticalSpeed = nextY >= p.lastStateY ? Math.max(62, p.jumpPower + 22) : 300;
        const maxFlySpeed = Math.max(p.flySpeed, p.walkSpeed * 1.6) + 32;
        if (horizontalDistance > (p.flying ? maxFlySpeed : maxHorizontalSpeed) * elapsed ||
            verticalDistance > (p.flying ? maxFlySpeed : maxVerticalSpeed) * elapsed) {
          // Reset timer and send correction so a player can NEVER be permanently frozen
          p.lastStateMs = now;
          send(ws, { t: 'correct', x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0 });
          break;
        }
        p.x = nextX;
        p.y = nextY;
        p.z = nextZ;
        p.lastStateMs = now;
        p.lastStateX = p.x;
        p.lastStateY = p.y;
        p.lastStateZ = p.z;
        p.vx = clampNum(msg.vx, -120, 120, 0);
        p.vy = clampNum(msg.vy, -300, 150, 0);
        p.vz = clampNum(msg.vz, -120, 120, 0);
        p.yaw = clampNum(msg.yaw, -100, 100, p.yaw);
        p.grounded = Boolean(msg.grounded);
        p.climbing = Boolean(msg.climbing);
        if (p.accountId && p.isAdmin && msg.flying !== undefined) p.flying = Boolean(msg.flying);
        p.swordEquipped = msg.swordEquipped !== false;
        p.emote = VALID_EMOTES.has(String(msg.emote || '')) ? String(msg.emote) : null;
        if (nextY < COMBAT.VOID_Y) {
          if (p.godMode) {
            respawnPlayer(p);
          } else {
            const killer = p.lastAttackerId ? players.get(p.lastAttackerId) : null;
            handleKO(p, killer && (Date.now() - p.lastHurtMs < 8000) ? killer : null, 'void');
          }
        }
        break;
      }
      case 'attack': {
        p.comboStep = msg.comboStep ? 1 : 0;
        queueServerAttack(p, msg.kind === 'lunge' ? 'lunge' : 'slash', msg.yaw);
        break;
      }
      case 'respawn': {
        const now = Date.now();
        if (!p.alive && p.respawnAt > 0 && now < p.respawnAt) break;
        if (p.alive && now - p.lastRespawnMs < COMBAT.MANUAL_RESPAWN_COOLDOWN_MS) break;
        respawnPlayer(p);
        break;
      }
      case 'prefs': {
        if (p.accountId) {
          const updated = store.updatePrefs(p.accountId, msg.prefs);
          if (updated) send(ws, { t: 'account_update', user: updated });
        }
        break;
      }
      case 'chat': {
        const now = Date.now();
        if (now - p.lastChatMs < 350) break; // gentle anti-spam
        p.lastChatMs = now;
        const text = String(msg.text || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 140);
        if (!text) break;

        // Admin slash commands
        if (text.startsWith('/')) {
          if (!p.accountId || !p.isAdmin) {
            send(ws, { t: 'system', text: 'Admin powers required for commands.' });
            break;
          }
          const parts = text.slice(1).trim().split(/\s+/);
          const cmd = (parts[0] || '').toLowerCase();
          const arg1 = parts[1] || '';
          const rest = parts.slice(1).join(' ');
          const target = findPlayerInRoom(arg1, p.room);
          const handled = executeAdminCommand(p, cmd, { target, arg: arg1, text: rest });
          if (!handled) {
            send(ws, { t: 'system', text: '/fly /flyspeed /god /invis /heal [all] /speed /jp /tp /bring [all] /freeze /unfreeze /kill /smite /kick /announce' });
          }
          break;
        }

        broadcast({
          t: 'chat',
          id: p.id,
          name: p.name,
          isAdmin: Boolean(p.isAdmin),
          color: p.skin.torso,
          text,
          ts: now
        }, null, p.room);
        break;
      }
      case 'admin_cmd': {
        if (!p.accountId || !p.isAdmin) break;
        const cmdMap = {
          fly: 'fly',
          flySpeed: 'flyspeed',
          god: 'god',
          invis: 'invis',
          heal: 'heal',
          healAll: 'heal',
          speed: 'speed',
          jumpPower: 'jumppower',
          tp: 'tp',
          bring: 'bring',
          bringAll: 'bring',
          freeze: 'freeze',
          smite: 'smite',
          kill: 'kill',
          kick: 'kick',
          announce: 'announce'
        };
        const mapped = cmdMap[msg.cmd];
        if (!mapped) break;
        const candidate = msg.targetId ? players.get(String(msg.targetId)) : null;
        const target = (candidate && candidate.room === p.room) ? candidate : null;
        executeAdminCommand(p, mapped, {
          target,
          arg: msg.targetId || '',
          all: msg.cmd === 'healAll' || msg.cmd === 'bringAll',
          toggle: msg.cmd === 'freeze',
          value: msg.value,
          text: msg.text,
          silent: true
        });
        break;
      }
      case 'parry': {
        const now = Date.now();
        if (!p.alive || !p.swordEquipped || now - (p.lastParryMs || 0) < 720) break;
        p.lastParryMs = now;
        p.parryUntil = now + 400;
        broadcast({ t: 'parry', id: p.id }, p.id, p.room);
        break;
      }
      case 'emote': {
        const rawEm = String(msg.name || '');
        p.emote = VALID_EMOTES.has(rawEm) ? rawEm : null;
        broadcast({ t: 'emote', id: p.id, name: p.emote }, p.id, p.room);
        break;
      }
      case 'vc_speaking': {
        p.voiceSpeaking = Boolean(msg.speaking && p.voiceActive);
        broadcast({ t: 'vc_speaking', id: p.id, speaking: p.voiceSpeaking }, p.id, p.room);
        break;
      }
      case 'vc_join': {
        p.voiceActive = true;
        const activeIds = [];
        for (const other of players.values()) {
          if (other.id !== p.id && other.voiceActive && other.room === p.room) activeIds.push(other.id);
        }
        send(ws, { t: 'vc_peers', ids: activeIds });
        broadcast({ t: 'vc_join', id: p.id }, p.id, p.room);
        break;
      }
      case 'vc_leave': {
        if (p.voiceActive) {
          p.voiceActive = false;
          p.voiceSpeaking = false;
          broadcast({ t: 'vc_leave', id: p.id }, p.id, p.room);
        }
        break;
      }
      case 'vc_signal': {
        if (!p.voiceActive || !msg.to || !msg.kind || !msg.data) break;
        const target = players.get(String(msg.to));
        if (target && target.voiceActive && target.room === p.room) {
          send(target.ws, { t: 'vc_signal', from: p.id, kind: String(msg.kind), data: msg.data });
        }
        break;
      }
      case 'ping': {
        send(ws, { t: 'pong', ts: msg.ts, serverTimeSec: (Date.now() - SERVER_START_MS) / 1000 });
        break;
      }
    }
  });

  ws.on('close', () => {
    removePlayer(id);
  });

  ws.on('error', () => {
    ws.terminate();
  });
});

// ---------------- Fixed 20 Hz Broadcast Tick (room-isolated) ----------------
let lastTickMs = Date.now();
setInterval(() => {
  const now = Date.now();
  const dt = Math.min(0.25, (now - lastTickMs) / 1000);
  lastTickMs = now;
  if (players.size === 0) return;

  for (const p of players.values()) {
    if (p.pendingAttack && now >= p.pendingAttack.hitAtMs) {
      resolvePendingAttackHits(p);
    }
  }

  const byRoom = new Map();
  for (const p of players.values()) {
    if (!p.alive && p.respawnAt > 0 && now >= p.respawnAt) respawnPlayer(p);
    if (p.alive && p.hp < COMBAT.MAX_HP && now - p.lastHurtMs > COMBAT.REGEN_DELAY_MS) {
      p.hp = Math.min(COMBAT.MAX_HP, p.hp + COMBAT.REGEN_PER_SEC * dt);
    }
    let list = byRoom.get(p.room);
    if (!list) { list = []; byRoom.set(p.room, list); }
    list.push(p);
  }

  const serverTimeSec = (now - SERVER_START_MS) / 1000;
  for (const roomPlayers of byRoom.values()) {
    const hasInvisible = roomPlayers.some(rp => rp.invisible);
    if (!hasInvisible) {
      const payload = JSON.stringify({
        t: 'snapshot',
        serverTimeSec,
        players: roomPlayers.map(rp => serializePlayer(rp))
      });
      for (const viewer of roomPlayers) {
        if (viewer.ws.readyState === 1) viewer.ws.send(payload);
      }
    } else {
      for (const viewer of roomPlayers) {
        if (viewer.ws.readyState !== 1) continue;
        viewer.ws.send(JSON.stringify({
          t: 'snapshot',
          serverTimeSec,
          players: roomPlayers.map(rp => serializePlayer(rp, viewer))
        }));
      }
    }
  }
}, 50);

// Flush DB cleanly on shutdown
process.on('SIGINT', () => { store.flush(); process.exit(0); });
process.on('SIGTERM', () => { store.flush(); process.exit(0); });

// Cleanup stale sockets every 30s
setInterval(() => {
  const now = Date.now();
  for (const [id, p] of players) {
    if (now - p.lastSeenMs > 45000) {
      p.ws.terminate();
      removePlayer(id);
    }
  }
}, 30000);

(async () => {
  await store.init();
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Cleave server listening on http://localhost:${PORT} (ws://localhost:${PORT}/ws) [db=${store.mode}]`);
  });
})();
