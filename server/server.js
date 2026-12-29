// Cleave Multiplayer Server (Node.js + ws)
// - Serves static client files (http://localhost:3000)
// - REST API for accounts, custom R6 skins, and permanent all-time leaderboard (CORS enabled for GitHub Pages)
// - 20 Hz WebSocket arena with server-validated PvP sword combat, KO/streak scoring, and synced disappearing tiles

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const { Store, DEFAULT_SKIN, sanitizeSkin, sanitizePrefs, isUsernameAdmin } = require('./db');

const PORT = parseInt(process.env.PORT || '3000', 10);
const MAX_PLAYERS = parseInt(process.env.MAX_PLAYERS || '24', 10);
const ROOT_DIR = path.resolve(__dirname, '..');
const SERVER_START_MS = Date.now();

const store = new Store();

const MAX_CONNS_PER_IP = parseInt(process.env.MAX_CONNS_PER_IP || '6', 10);

const COMBAT = {
  SLASH: { reach: 7.4, innerReach: 2.3, arcCos: Math.cos(Math.PI * 0.50), damage: 12, knock: 14, cooldownMs: 280, hitDelayMs: 90, hitWindowMs: 105, koPoints: 10 },
  LUNGE: { reach: 9.8, innerReach: 2.5, arcCos: Math.cos(Math.PI * 0.38), damage: 22, knock: 26, cooldownMs: 380, hitDelayMs: 75, hitWindowMs: 135, koPoints: 15 },
  STREAK_BONUS_STEP: 5,
  STREAK_BONUS_CAP: 25,
  REGEN_DELAY_MS: 3000,
  REGEN_PER_SEC: 8,
  RESPAWN_DELAY_MS: 1800,
  MANUAL_RESPAWN_COOLDOWN_MS: 1000,
  MAX_HP: 100,
  VOID_Y: -260
};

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
  const fwd = req.headers && req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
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
          broadcast({ t: 'profile', id: p.id, name: p.name, skin: p.skin, isGuest: false, isAdmin: Boolean(p.isAdmin) });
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
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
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

function serializePlayer(p) {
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
    x: Number(p.x.toFixed(2)),
    y: Number(p.y.toFixed(2)),
    z: Number(p.z.toFixed(2)),
    vx: Number(p.vx.toFixed(2)),
    vy: Number(p.vy.toFixed(2)),
    vz: Number(p.vz.toFixed(2)),
    yaw: Number(p.yaw.toFixed(3)),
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

function sendLiveLeaderboard() {
  const board = Array.from(players.values())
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
  broadcast({ t: 'leaderboard', board });
}

function broadcastGlobalLeaderboard() {
  broadcast({ t: 'global_leaderboard', board: store.getLeaderboard(50) });
}

function handleKO(victim, killer, reason) {
  if (!victim.alive) return;
  victim.alive = false;
  victim.hp = 0;
  victim.deaths += 1;
  const _victimWasStreak = victim.streak || 0;
  victim.streak = 0;
  victim.respawnAt = Date.now() + COMBAT.RESPAWN_DELAY_MS;

  if (victim.accountId) {
    const updatedVictim = store.recordDeath(victim.accountId);
    if (updatedVictim) send(victim.ws, { t: 'account_update', user: updatedVictim });
    broadcastGlobalLeaderboard();
  }

  let awarded = 0;
  if (killer && killer.id !== victim.id) {
    killer.kos += 1;
    killer.streak += 1;
    const base = reason === 'lunge' ? COMBAT.LUNGE.koPoints : COMBAT.SLASH.koPoints;
    const bonus = Math.min(COMBAT.STREAK_BONUS_CAP, Math.max(0, killer.streak - 1) * COMBAT.STREAK_BONUS_STEP);
    const bountyClaimed = _victimWasStreak >= 5 ? 150 : 0;
    awarded = base + bonus + bountyClaimed;
    killer.score += awarded; // Live session score stays comparable against guests
    if (killer.accountId) {
      const updated = store.recordKO(killer.accountId, awarded, killer.streak);
      if (updated) {
        send(killer.ws, { t: 'account_update', user: updated });
      }
    }
  }

  const prevVictimStreak = _victimWasStreak;
  broadcast({
    t: 'ko',
    victimId: victim.id,
    victimName: victim.name,
    killerId: killer ? killer.id : null,
    killerName: killer ? killer.name : null,
    awarded,
    bountyClaimed: (killer && prevVictimStreak >= 5) ? 150 : 0,
    killerStreak: killer ? killer.streak : 0,
    reason: reason || 'sword'
  }, null, victim.room);
  sendLiveLeaderboard();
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
  }, attacker.id);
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
    skin: sanitizeSkin(DEFAULT_SKIN),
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

  send(ws, {
    t: 'welcome',
    id,
    serverTimeSec: (Date.now() - SERVER_START_MS) / 1000,
    self: serializePlayer(p),
    players: Array.from(players.values()).map(serializePlayer),
    globalBoard: store.getLeaderboard(50)
  });

  broadcast({ t: 'join', player: serializePlayer(p) }, id);
  sendLiveLeaderboard();

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch (_) { return; }
    if (!msg || typeof msg !== 'object') return;
    p.lastSeenMs = Date.now();

    switch (msg.t) {
      case 'hello': {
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
            p.skin = sanitizeSkin(user.skin);
            send(ws, { t: 'account_update', user: store.publicUser(user) });
          } else {
            p.accountId = null;
            p.isAdmin = false;
          }
        }
        if (!p.accountId) {
          p.name = 'Guest-' + p.id.slice(0, 4).toUpperCase();
          p.isAdmin = false;
          if (msg.skin !== undefined) p.skin = sanitizeSkin(msg.skin, p.skin);
        }
        if (msg.room !== undefined) p.room = sanitizeRoom(msg.room);
        broadcast({ t: 'profile', id: p.id, name: p.name, skin: p.skin, isGuest: !p.accountId, isAdmin: Boolean(p.isAdmin) });
        sendLiveLeaderboard();
        break;
      }
      case 'skin': {
        const nextSkin = sanitizeSkin(msg.skin, p.skin);
        p.skin = nextSkin;
        if (p.accountId) {
          const updated = store.updateSkin(p.accountId, nextSkin);
          if (updated) send(ws, { t: 'account_update', user: updated });
          broadcastGlobalLeaderboard();
        }
        broadcast({ t: 'profile', id: p.id, name: p.name, skin: p.skin, isGuest: !p.accountId, isAdmin: Boolean(p.isAdmin) });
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
        broadcast({ t: 'profile', id: p.id, name: p.name, skin: p.skin, isGuest: true, isAdmin: false });
        sendLiveLeaderboard();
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
        p.emote = (msg.emote === 'wave' || msg.emote === 'dance' || msg.emote === 'flip') ? msg.emote : null;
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
          const findTarget = (q) => {
            if (!q) return null;
            const lq = q.toLowerCase();
            for (const other of players.values()) {
              if (other.name.toLowerCase() === lq || other.name.toLowerCase().startsWith(lq)) return other;
            }
            return null;
          };

          const sendAdminState = (tgt) => {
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
          };
          const teleportPlayer = (tgt, x, y, z) => {
            const nowTp = Date.now();
            tgt.x = x; tgt.y = y; tgt.z = z;
            tgt.vx = 0; tgt.vy = 0; tgt.vz = 0;
            tgt.kbGraceUntil = nowTp + 900;
            tgt.lastStateMs = nowTp;
            tgt.lastStateX = x; tgt.lastStateY = y; tgt.lastStateZ = z;
            send(tgt.ws, { t: 'respawn', id: tgt.id, x, y, z, yaw: tgt.yaw, hp: tgt.hp });
          };

          if (cmd === 'fly') {
            p.flying = !p.flying;
            sendAdminState(p);
            send(ws, { t: 'system', text: p.flying ? 'Fly ON (WASD toward camera, Space up, Shift/Ctrl/C down).' : 'Fly OFF.' });
          } else if (cmd === 'flyspeed') {
            p.flySpeed = clampNum(arg1, 16, 180, 56);
            sendAdminState(p);
            send(ws, { t: 'system', text: `FlySpeed set to ${p.flySpeed}.` });
          } else if (cmd === 'god') {
            p.godMode = !p.godMode;
            sendAdminState(p);
            send(ws, { t: 'system', text: p.godMode ? 'God mode ON (invincible + void immunity).' : 'God mode OFF.' });
          } else if (cmd === 'invis' || cmd === 'invisible') {
            p.invisible = !p.invisible;
            sendAdminState(p);
            send(ws, { t: 'system', text: p.invisible ? 'Invisible ON.' : 'Invisible OFF.' });
          } else if (cmd === 'heal') {
            if (arg1.toLowerCase() === 'all') {
              for (const other of players.values()) other.hp = COMBAT.MAX_HP;
              broadcast({ t: 'system', text: `${p.name} healed everyone to 100 HP.` });
            } else if (arg1) {
              const tgt = findTarget(arg1);
              if (!tgt) { send(ws, { t: 'system', text: `Player "${arg1}" not found.` }); break; }
              tgt.hp = COMBAT.MAX_HP;
              send(ws, { t: 'system', text: `Healed ${tgt.name} to 100 HP.` });
            } else {
              p.hp = COMBAT.MAX_HP;
              send(ws, { t: 'system', text: 'Healed to 100 HP.' });
            }
          } else if (cmd === 'speed') {
            p.walkSpeed = clampNum(arg1, 4, 120, 16);
            sendAdminState(p);
            send(ws, { t: 'system', text: `WalkSpeed set to ${p.walkSpeed}.` });
          } else if (cmd === 'jumppower' || cmd === 'jp') {
            p.jumpPower = clampNum(arg1, 20, 160, 50);
            sendAdminState(p);
            send(ws, { t: 'system', text: `JumpPower set to ${p.jumpPower}.` });
          } else if (cmd === 'tp' || cmd === 'goto') {
            const tgt = findTarget(arg1);
            if (!tgt) { send(ws, { t: 'system', text: `Player "${arg1}" not found.` }); break; }
            teleportPlayer(p, tgt.x, tgt.y + 1, tgt.z + 3);
            send(ws, { t: 'system', text: `Teleported to ${tgt.name}.` });
          } else if (cmd === 'bring') {
            if (arg1.toLowerCase() === 'all') {
              let i = 0;
              for (const other of players.values()) {
                if (other.id === p.id) continue;
                const ang = (i++ * 1.1);
                teleportPlayer(other, p.x + Math.cos(ang) * 4.5, p.y + 1, p.z + Math.sin(ang) * 4.5);
              }
              broadcast({ t: 'system', text: `${p.name} brought all players.` });
            } else {
              const tgt = findTarget(arg1);
              if (!tgt || tgt.id === p.id) { send(ws, { t: 'system', text: `Cannot bring "${arg1}".` }); break; }
              teleportPlayer(tgt, p.x + 2, p.y + 1, p.z + 2);
              send(ws, { t: 'system', text: `Brought ${tgt.name}.` });
            }
          } else if (cmd === 'freeze') {
            const tgt = findTarget(arg1);
            if (!tgt || tgt.isAdmin) { send(ws, { t: 'system', text: `Cannot freeze "${arg1}".` }); break; }
            tgt.frozen = true;
            sendAdminState(tgt);
            broadcast({ t: 'system', text: `${tgt.name} was frozen by ${p.name}.` });
          } else if (cmd === 'unfreeze') {
            const tgt = findTarget(arg1);
            if (!tgt) { send(ws, { t: 'system', text: `Player "${arg1}" not found.` }); break; }
            tgt.frozen = false;
            sendAdminState(tgt);
            broadcast({ t: 'system', text: `${tgt.name} was unfrozen by ${p.name}.` });
          } else if (cmd === 'kill') {
            const tgt = findTarget(arg1);
            if (!tgt) { send(ws, { t: 'system', text: `Player "${arg1}" not found.` }); break; }
            handleKO(tgt, p, 'admin');
            broadcast({ t: 'system', text: `${p.name} KO'd ${tgt.name}.` });
          } else if (cmd === 'kick') {
            const tgt = findTarget(arg1);
            if (!tgt || tgt.id === p.id) { send(ws, { t: 'system', text: `Cannot kick "${arg1}".` }); break; }
            send(tgt.ws, { t: 'error', message: `Kicked by admin ${p.name}.` });
            tgt.ws.close(4000, 'Kicked by admin');
            broadcast({ t: 'system', text: `${tgt.name} was kicked by ${p.name}.` });
          } else if (cmd === 'smite') {
            const tgt = findTarget(arg1);
            if (!tgt) { send(ws, { t: 'system', text: `Player "${arg1}" not found.` }); break; }
            broadcast({ t: 'smite_fx', x: tgt.x, y: tgt.y, z: tgt.z });
            handleKO(tgt, p, 'smite');
            broadcast({ t: 'system', text: `${p.name} smote ${tgt.name}!` });
          } else if (cmd === 'announce') {
            if (!rest) break;
            broadcast({ t: 'announce', text: rest.slice(0, 100), from: p.name });
            broadcast({ t: 'system', text: `[ADMIN ${p.name}]: ${rest.slice(0, 100)}` });
          } else {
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
        });
        break;
      }
      case 'admin_cmd': {
        if (!p.accountId || !p.isAdmin) break;
        const sendState = (tgt) => send(tgt.ws, {
          t: 'admin_state',
          flying: tgt.flying,
          flySpeed: tgt.flySpeed,
          jumpPower: tgt.jumpPower,
          invisible: tgt.invisible,
          frozen: tgt.frozen,
          godMode: tgt.godMode,
          walkSpeed: tgt.walkSpeed
        });
        const tpEntity = (tgt, x, y, z) => {
          const nowTp = Date.now();
          tgt.x = x; tgt.y = y; tgt.z = z;
          tgt.vx = 0; tgt.vy = 0; tgt.vz = 0;
          tgt.kbGraceUntil = nowTp + 900;
          tgt.lastStateMs = nowTp;
          tgt.lastStateX = x; tgt.lastStateY = y; tgt.lastStateZ = z;
          send(tgt.ws, { t: 'respawn', id: tgt.id, x, y, z, yaw: tgt.yaw, hp: tgt.hp });
        };
        const tgt = msg.targetId ? players.get(String(msg.targetId)) : null;

        if (msg.cmd === 'fly') {
          p.flying = Boolean(msg.value !== undefined ? msg.value : !p.flying);
          sendState(p);
        } else if (msg.cmd === 'flySpeed') {
          p.flySpeed = clampNum(msg.value, 16, 180, 56);
          sendState(p);
        } else if (msg.cmd === 'god') {
          p.godMode = Boolean(msg.value !== undefined ? msg.value : !p.godMode);
          sendState(p);
        } else if (msg.cmd === 'invis') {
          p.invisible = Boolean(msg.value !== undefined ? msg.value : !p.invisible);
          sendState(p);
        } else if (msg.cmd === 'heal') {
          p.hp = COMBAT.MAX_HP;
        } else if (msg.cmd === 'healAll') {
          for (const other of players.values()) other.hp = COMBAT.MAX_HP;
          broadcast({ t: 'system', text: `${p.name} healed everyone to 100 HP.` });
        } else if (msg.cmd === 'speed') {
          p.walkSpeed = clampNum(msg.value, 4, 120, 16);
          sendState(p);
        } else if (msg.cmd === 'jumpPower') {
          p.jumpPower = clampNum(msg.value, 20, 160, 50);
          sendState(p);
        } else if (msg.cmd === 'tp' && tgt) {
          tpEntity(p, tgt.x, tgt.y + 1, tgt.z + 3);
        } else if (msg.cmd === 'bring' && tgt && tgt.id !== p.id) {
          tpEntity(tgt, p.x + 2, p.y + 1, p.z + 2);
        } else if (msg.cmd === 'bringAll') {
          let i = 0;
          for (const other of players.values()) {
            if (other.id === p.id) continue;
            const ang = (i++ * 1.1);
            tpEntity(other, p.x + Math.cos(ang) * 4.5, p.y + 1, p.z + Math.sin(ang) * 4.5);
          }
          broadcast({ t: 'system', text: `${p.name} brought all players.` });
        } else if (msg.cmd === 'freeze' && tgt && !tgt.isAdmin) {
          tgt.frozen = !tgt.frozen;
          sendState(tgt);
          broadcast({ t: 'system', text: `${tgt.name} was ${tgt.frozen ? 'frozen' : 'unfrozen'} by ${p.name}.` });
        } else if (msg.cmd === 'smite' && tgt) {
          broadcast({ t: 'smite_fx', x: tgt.x, y: tgt.y, z: tgt.z });
          handleKO(tgt, p, 'smite');
          broadcast({ t: 'system', text: `${p.name} smote ${tgt.name}!` });
        } else if (msg.cmd === 'kill' && tgt) {
          handleKO(tgt, p, 'admin');
          broadcast({ t: 'system', text: `${p.name} KO'd ${tgt.name}.` });
        } else if (msg.cmd === 'kick' && tgt && tgt.id !== p.id) {
          send(tgt.ws, { t: 'error', message: `Kicked by admin ${p.name}.` });
          tgt.ws.close(4000, 'Kicked by admin');
          broadcast({ t: 'system', text: `${tgt.name} was kicked by ${p.name}.` });
        } else if (msg.cmd === 'announce' && msg.text) {
          const text = String(msg.text).replace(/[\r\n\t]+/g, ' ').trim().slice(0, 100);
          if (text) {
            broadcast({ t: 'announce', text, from: p.name });
            broadcast({ t: 'system', text: `[ADMIN ${p.name}]: ${text}` });
          }
        }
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
        const allowed = new Set(['wave', 'dance', 'flip', 'point', 'salute', '']);
        const em = allowed.has(String(msg.name || '')) ? String(msg.name || '') : '';
        p.emote = em || null;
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
    if (p.voiceActive) {
      p.voiceActive = false;
      broadcast({ t: 'vc_leave', id }, id);
    }
    p.pendingAttack = null;
    players.delete(id);
    broadcast({ t: 'leave', id });
    sendLiveLeaderboard();
  });

  ws.on('error', () => {
    ws.terminate();
  });
});

// ---------------- Fixed 20 Hz Broadcast Tick ----------------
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

  const snap = [];
  for (const p of players.values()) {
    if (!p.alive && p.respawnAt > 0 && now >= p.respawnAt) respawnPlayer(p);
    if (p.alive && p.hp < COMBAT.MAX_HP && now - p.lastHurtMs > COMBAT.REGEN_DELAY_MS) {
      p.hp = Math.min(COMBAT.MAX_HP, p.hp + COMBAT.REGEN_PER_SEC * dt);
    }
    snap.push(serializePlayer(p));
  }

  broadcast({
    t: 'snapshot',
    serverTimeSec: (now - SERVER_START_MS) / 1000,
    players: snap
  });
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
      players.delete(id);
      broadcast({ t: 'leave', id });
    }
  }
}, 30000);

(async () => {
  await store.init();
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Cleave server listening on http://localhost:${PORT} (ws://localhost:${PORT}/ws) [db=${store.mode}]`);
  });
})();
