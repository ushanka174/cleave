// Persistent store for Cleave accounts, custom R6 skins, preferences, and scores.
// - If SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set: syncs to Supabase Postgres
//   using Node's built-in fetch (zero extra npm dependencies!).
// - Otherwise: falls back to local DATA_DIR/cleave-data.json for local testing.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const DB_FILE = path.join(DATA_DIR, 'cleave-data.json');
const COSMETICS_FILE = path.join(__dirname, '..', 'config', 'cosmetics.json');
const SESSION_TTL_MS = 365 * 24 * 60 * 60 * 1000; // 365 days (sliding renewal on use)
const SB_PAGE_SIZE = 1000;

const SUPABASE_URL = String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SUPABASE_KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const USE_SUPABASE = Boolean(SUPABASE_URL && SUPABASE_KEY);

const DEFAULT_PREFS = {
  autoJumpMode: 'auto',
  forceShowJoy: false,
  muted: false,
  camDist: 16
};

const ADMIN_SET = new Set(
  String(process.env.ADMIN_USERNAMES || '')
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter(Boolean)
);

function isUsernameAdmin(username) {
  return Boolean(username && ADMIN_SET.has(String(username).trim().toLowerCase()));
}

function sanitizePrefs(raw, fallback = DEFAULT_PREFS) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const aj = (src.autoJumpMode === 'auto' || src.autoJumpMode === 'on' || src.autoJumpMode === 'off')
    ? src.autoJumpMode : fallback.autoJumpMode;
  const dist = Number(src.camDist);
  return {
    autoJumpMode: aj,
    forceShowJoy: typeof src.forceShowJoy === 'boolean' ? src.forceShowJoy : Boolean(fallback.forceShowJoy),
    muted: typeof src.muted === 'boolean' ? src.muted : Boolean(fallback.muted),
    camDist: Number.isFinite(dist) ? Math.max(7, Math.min(36, dist)) : fallback.camDist
  };
}

const DEFAULT_SKIN = {
  head: '#fcd5b5',
  torso: '#dc2626',
  leftArm: '#fcd5b5',
  rightArm: '#fcd5b5',
  leftLeg: '#1e293b',
  rightLeg: '#1e293b',
  face: 'smile',
  hat: 'none',
  back: 'none',
  weapon: 'classic'
};

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const VALID_FACES = new Set([
  'smile', 'grin', 'cool', 'wink', 'smug',
  'angry', 'surprised', 'happy', 'sleepy', 'hurt'
]);
const VALID_HATS = new Set([
  'none', 'dominus', 'crown', 'valkyrie', 'tophat',
  'cap', 'wizard', 'halo', 'bandana', 'horns'
]);
const VALID_BACKS = new Set([
  'none', 'cape', 'wings', 'darkwings', 'katana', 'shield', 'jetpack'
]);

const DEFAULT_WEAPON_UNLOCKS = {
  sunblade: { streak: 3 },
  void: { kos: 50 },
  frost: { kos: 5 },
  emerald: { kos: 15 }
};

function loadWeaponCatalog() {
  const valid = new Set(['classic', 'crimson', 'sunblade', 'void', 'frost', 'emerald']);
  const unlocks = Object.assign({}, DEFAULT_WEAPON_UNLOCKS);
  try {
    const raw = JSON.parse(fs.readFileSync(COSMETICS_FILE, 'utf8'));
    if (raw && Array.isArray(raw.weaponSkins)) {
      for (const item of raw.weaponSkins) {
        if (!item || typeof item.id !== 'string') continue;
        const id = item.id.trim().toLowerCase();
        if (!id) continue;
        valid.add(id);
        if (item.unlock && typeof item.unlock === 'object') {
          unlocks[id] = item.unlock;
        } else {
          delete unlocks[id];
        }
      }
    }
  } catch (err) {
    console.warn('[DB] Using built-in weapon unlock rules:', err.message);
  }
  return { valid, unlocks };
}

const WEAPON_CATALOG = loadWeaponCatalog();
const VALID_WEAPONS = WEAPON_CATALOG.valid;
const WEAPON_UNLOCKS = WEAPON_CATALOG.unlocks;

function isWeaponUnlocked(weaponId, stats) {
  const id = String(weaponId || '').trim().toLowerCase();
  if (!VALID_WEAPONS.has(id)) return false;
  const req = WEAPON_UNLOCKS[id];
  if (!req) return true;
  if (!stats || typeof stats !== 'object') return false;
  const kos = Number(stats.kos) || 0;
  const bestStreak = Number(stats.bestStreak) || 0;
  if (typeof req.kos === 'number' && kos < req.kos) return false;
  if (typeof req.streak === 'number' && bestStreak < req.streak) return false;
  return true;
}

function sanitizeSkin(raw, fallback = DEFAULT_SKIN, unlockStats = undefined) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const pick = (k) => HEX_RE.test(String(src[k] || '')) ? String(src[k]).toLowerCase() : fallback[k];
  const rawFace = typeof src.face === 'string' ? src.face.trim().toLowerCase() : '';
  const rawHat = typeof src.hat === 'string' ? src.hat.trim().toLowerCase() : '';
  const rawBack = typeof src.back === 'string' ? src.back.trim().toLowerCase() : '';
  const rawWeapon = typeof src.weapon === 'string' ? src.weapon.trim().toLowerCase() : '';
  const face = VALID_FACES.has(rawFace) ? rawFace : (VALID_FACES.has(fallback.face) ? fallback.face : 'smile');
  const hat = VALID_HATS.has(rawHat) ? rawHat : (VALID_HATS.has(fallback.hat) ? fallback.hat : 'none');
  const back = VALID_BACKS.has(rawBack) ? rawBack : (VALID_BACKS.has(fallback.back) ? fallback.back : 'none');

  let weapon = VALID_WEAPONS.has(rawWeapon)
    ? rawWeapon
    : (VALID_WEAPONS.has(fallback.weapon) ? fallback.weapon : 'classic');

  if (unlockStats !== undefined && !isWeaponUnlocked(weapon, unlockStats)) {
    const fallbackWeapon = VALID_WEAPONS.has(fallback.weapon) ? fallback.weapon : 'classic';
    weapon = isWeaponUnlocked(fallbackWeapon, unlockStats) ? fallbackWeapon : 'classic';
  }

  return {
    head: pick('head'),
    torso: pick('torso'),
    leftArm: pick('leftArm'),
    rightArm: pick('rightArm'),
    leftLeg: pick('leftLeg'),
    rightLeg: pick('rightLeg'),
    face,
    hat,
    back,
    weapon
  };
}

function validateUsername(raw) {
  const name = String(raw || '').trim();
  if (name.length < 3 || name.length > 18) return { ok: false, error: 'Username must be 3–18 characters.' };
  if (!/^[a-zA-Z0-9_-]+$/.test(name)) return { ok: false, error: 'Username can only use letters, numbers, _ and -.' };
  return { ok: true, name, key: name.toLowerCase() };
}

function scryptAsync(password, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(String(password), salt, 64, (err, derived) => {
      if (err) reject(err);
      else resolve(derived);
    });
  });
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = (await scryptAsync(password, salt)).toString('hex');
  return `${salt}:${hash}`;
}

async function verifyPassword(password, stored) {
  if (!stored || typeof stored !== 'string' || !stored.includes(':')) return false;
  const [salt, keyHex] = stored.split(':');
  const derived = await scryptAsync(password, salt);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

async function sbFetch(endpoint, options = {}) {
  const headers = Object.assign({
    apikey: SUPABASE_KEY,
    'Content-Type': 'application/json'
  }, options.headers || {});
  if (!SUPABASE_KEY.startsWith('sb_secret_')) {
    headers.Authorization = `Bearer ${SUPABASE_KEY}`;
  }
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${endpoint}`, Object.assign({}, options, { headers }));
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Supabase ${endpoint} (${res.status}): ${txt}`);
  }
  const ct = res.headers.get('content-type') || '';
  return ct.includes('application/json') ? res.json() : null;
}

async function sbFetchAll(table, orderBy) {
  const rows = [];
  let offset = 0;
  while (true) {
    const qs = orderBy
      ? `${table}?select=*&order=${orderBy}&limit=${SB_PAGE_SIZE}&offset=${offset}`
      : `${table}?select=*&limit=${SB_PAGE_SIZE}&offset=${offset}`;
    const page = await sbFetch(qs);
    if (!Array.isArray(page) || page.length === 0) break;
    rows.push(...page);
    if (page.length < SB_PAGE_SIZE) break;
    offset += page.length;
  }
  return rows;
}

class Store {
  constructor() {
    this.data = { users: {}, sessions: {} };
    this.dirty = false;
    this.saveTimer = null;
    this.ready = false;
    this.supabaseAvailable = USE_SUPABASE;
    this.mode = USE_SUPABASE ? 'supabase' : 'json';
    this._writeQueues = new Map();
    if (!USE_SUPABASE) this.loadLocal();
  }

  async init() {
    if (USE_SUPABASE) {
      try {
        const [users, sessions] = await Promise.all([
          sbFetchAll('sfoth_users', 'id.asc'),
          sbFetchAll('sfoth_sessions', 'token.asc')
        ]);
        this.data.users = {};
        this.data.sessions = {};
        for (const row of (users || [])) {
          this.data.users[row.id] = {
            id: row.id,
            username: row.username,
            usernameKey: row.username_key,
            passwordHash: row.password_hash,
            skin: sanitizeSkin(row.skin),
            prefs: sanitizePrefs(row.prefs),
            score: row.score || 0,
            kos: row.kos || 0,
            deaths: row.deaths || 0,
            bestStreak: row.best_streak || 0,
            createdAt: row.created_at
          };
        }
        const now = Date.now();
        let expiredRemote = false;
        for (const s of (sessions || [])) {
          if (Number(s.expires_at) >= now && this.data.users[s.user_id]) {
            this.data.sessions[s.token] = { userId: s.user_id, expiresAt: Number(s.expires_at) };
          } else {
            expiredRemote = true;
          }
        }
        if (expiredRemote) {
          this._sbEnqueue('sessions:prune', `sfoth_sessions?expires_at=lt.${now}`, { method: 'DELETE' }, 'pruneExpiredSessions');
        }
        this.ready = true;
        console.log(`[DB] Connected to Supabase (${Object.keys(this.data.users).length} accounts, ${Object.keys(this.data.sessions).length} active sessions)`);
      } catch (err) {
        console.error('[DB] Supabase load failed:', err.message);
        console.error('[DB] Check SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and run supabase-schema.sql');
        this.supabaseAvailable = false;
        this.loadLocal();
        this.mode = 'json-fallback';
        this.ready = true;
        console.log(`[DB] Falling back to local JSON file (${DB_FILE})`);
      }
    } else {
      this.ready = true;
      console.log(`[DB] Using local JSON file (${DB_FILE})`);
    }
    setInterval(() => this.pruneSessions(), 60 * 60 * 1000).unref();
  }

  loadLocal() {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      if (fs.existsSync(DB_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          this.data.users = {};
          for (const [id, u] of Object.entries(parsed.users || {})) {
            if (!u || typeof u !== 'object') continue;
            this.data.users[id] = Object.assign({}, u, {
              skin: sanitizeSkin(u.skin),
              prefs: sanitizePrefs(u.prefs)
            });
          }
          this.data.sessions = parsed.sessions || {};
        }
      }
    } catch (err) {
      console.error('Failed to load DB file, starting fresh:', err.message);
      this.data = { users: {}, sessions: {} };
    }
    this.pruneSessions();
  }

  scheduleSave() {
    if (this.supabaseAvailable) return;
    this.dirty = true;
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.flush();
    }, 250);
  }

  flush() {
    if (this.supabaseAvailable || !this.dirty) return;
    this.dirty = false;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = DB_FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
      fs.renameSync(tmp, DB_FILE);
    } catch (err) {
      console.error('Failed to save DB file:', err.message);
      this.dirty = true;
    }
  }

  _sbEnqueue(queueKey, endpoint, options, label) {
    if (!this.supabaseAvailable) return Promise.resolve();
    const prev = this._writeQueues.get(queueKey) || Promise.resolve();
    const task = prev
      .catch(() => {})
      .then(async () => {
        try {
          await sbFetch(endpoint, options);
        } catch (firstErr) {
          await new Promise(r => setTimeout(r, 1500));
          await sbFetch(endpoint, options);
        }
      });
    const tracked = task.catch(err => {
      console.error(`[DB] ${label} failed after retry:`, err.message);
    }).finally(() => {
      if (this._writeQueues.get(queueKey) === tracked) {
        this._writeQueues.delete(queueKey);
      }
    });
    this._writeQueues.set(queueKey, tracked);
    return task;
  }

  _userRow(u) {
    return {
      id: u.id,
      username: u.username,
      username_key: u.usernameKey,
      password_hash: u.passwordHash,
      skin: u.skin,
      prefs: u.prefs,
      score: u.score || 0,
      kos: u.kos || 0,
      deaths: u.deaths || 0,
      best_streak: u.bestStreak || 0,
      created_at: u.createdAt
    };
  }

  _syncUser(u) {
    if (!this.supabaseAvailable || !u) return Promise.resolve();
    return this._sbEnqueue(`user:${u.id}`, 'sfoth_users?on_conflict=id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(this._userRow(u))
    }, 'syncUser');
  }

  _syncSession(token, userId, expiresAt) {
    if (!this.supabaseAvailable) return Promise.resolve();
    return this._sbEnqueue(`session:${token}`, 'sfoth_sessions?on_conflict=token', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ token, user_id: userId, expires_at: expiresAt })
    }, 'syncSession');
  }

  _deleteSession(token) {
    if (!this.supabaseAvailable) return Promise.resolve();
    return this._sbEnqueue(`session:${token}`, `sfoth_sessions?token=eq.${encodeURIComponent(token)}`, {
      method: 'DELETE'
    }, 'deleteSession');
  }

  pruneSessions() {
    const now = Date.now();
    let removed = false;
    for (const [tok, sess] of Object.entries(this.data.sessions)) {
      if (!sess || sess.expiresAt < now || !this.data.users[sess.userId]) {
        delete this.data.sessions[tok];
        removed = true;
      }
    }
    if (removed) {
      if (this.supabaseAvailable) {
        this._sbEnqueue('sessions:prune', `sfoth_sessions?expires_at=lt.${now}`, { method: 'DELETE' }, 'pruneExpiredSessions');
      }
      this.scheduleSave();
    }
  }

  publicUser(u) {
    if (!u) return null;
    return {
      id: u.id,
      username: u.username,
      skin: sanitizeSkin(u.skin),
      prefs: sanitizePrefs(u.prefs),
      isAdmin: isUsernameAdmin(u.username),
      score: u.score || 0,
      kos: u.kos || 0,
      deaths: u.deaths || 0,
      bestStreak: u.bestStreak || 0,
      createdAt: u.createdAt
    };
  }

  createSession(userId) {
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = Date.now() + SESSION_TTL_MS;
    this.data.sessions[token] = { userId, expiresAt };
    this._syncSession(token, userId, expiresAt).catch(() => {});
    this.scheduleSave();
    return token;
  }

  async register(usernameRaw, passwordRaw, initialSkin) {
    const v = validateUsername(usernameRaw);
    if (!v.ok) return { ok: false, error: v.error };
    const pw = String(passwordRaw || '');
    if (pw.length < 6) return { ok: false, error: 'Password must be at least 6 characters.' };
    if (pw.length > 128) return { ok: false, error: 'Password is too long.' };

    for (const u of Object.values(this.data.users)) {
      if (u.usernameKey === v.key) {
        return { ok: false, error: 'That username is already taken.' };
      }
    }

    const passwordHash = await hashPassword(pw);
    // Re-check uniqueness after async hashing to prevent race duplicates
    for (const u of Object.values(this.data.users)) {
      if (u.usernameKey === v.key) {
        return { ok: false, error: 'That username is already taken.' };
      }
    }

    const id = 'u_' + crypto.randomBytes(12).toString('hex');
    const user = {
      id,
      username: v.name,
      usernameKey: v.key,
      passwordHash,
      skin: sanitizeSkin(initialSkin, DEFAULT_SKIN, { kos: 0, bestStreak: 0 }),
      prefs: sanitizePrefs({}),
      score: 0,
      kos: 0,
      deaths: 0,
      bestStreak: 0,
      createdAt: new Date().toISOString()
    };
    this.data.users[id] = user;

    if (this.supabaseAvailable) {
      try {
        await sbFetch('sfoth_users', {
          method: 'POST',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify(this._userRow(user))
        });
      } catch (err) {
        delete this.data.users[id];
        console.error('[DB] register insert failed:', err.message);
        return { ok: false, error: 'Failed to create account. Please try again.' };
      }
    }

    const token = this.createSession(id);
    this.flush();
    return { ok: true, token, user: this.publicUser(user) };
  }

  async login(usernameRaw, passwordRaw) {
    const v = validateUsername(usernameRaw);
    if (!v.ok) return { ok: false, error: 'Invalid username or password.' };
    const user = Object.values(this.data.users).find(u => u.usernameKey === v.key);
    if (!user || !(await verifyPassword(String(passwordRaw || ''), user.passwordHash))) {
      return { ok: false, error: 'Invalid username or password.' };
    }
    const token = this.createSession(user.id);
    return { ok: true, token, user: this.publicUser(user) };
  }

  logout(token) {
    if (token && this.data.sessions[token]) {
      delete this.data.sessions[token];
      this._deleteSession(token).catch(() => {});
      this.scheduleSave();
    }
  }

  getUserByToken(token) {
    if (!token || typeof token !== 'string') return null;
    const sess = this.data.sessions[token];
    if (!sess) return null;
    const now = Date.now();
    if (sess.expiresAt < now) {
      delete this.data.sessions[token];
      this._deleteSession(token).catch(() => {});
      this.scheduleSave();
      return null;
    }
    // Sliding renewal: if less than 330 days remain, refresh expiry so active users stay signed in
    const renewThreshold = 330 * 24 * 60 * 60 * 1000;
    if (sess.expiresAt - now < renewThreshold) {
      sess.expiresAt = now + SESSION_TTL_MS;
      this._syncSession(token, sess.userId, sess.expiresAt).catch(() => {});
      this.scheduleSave();
    }
    return this.data.users[sess.userId] || null;
  }

  updatePrefs(userId, prefsRaw) {
    const user = this.data.users[userId];
    if (!user) return null;
    user.prefs = sanitizePrefs(prefsRaw, user.prefs || DEFAULT_PREFS);
    this._syncUser(user).catch(() => {});
    this.scheduleSave();
    return this.publicUser(user);
  }

  updateSkin(userId, skinRaw) {
    const user = this.data.users[userId];
    if (!user) return null;
    const stats = { kos: user.kos || 0, bestStreak: user.bestStreak || 0 };
    user.skin = sanitizeSkin(skinRaw, user.skin || DEFAULT_SKIN, stats);
    this._syncUser(user).catch(() => {});
    this.scheduleSave();
    return this.publicUser(user);
  }

  recordKO(killerUserId, points, currentStreak) {
    if (!killerUserId) return null;
    const user = this.data.users[killerUserId];
    if (!user) return null;
    user.score = (user.score || 0) + Math.max(0, Math.floor(points));
    user.kos = (user.kos || 0) + 1;
    if (currentStreak > (user.bestStreak || 0)) user.bestStreak = currentStreak;
    this._syncUser(user).catch(() => {});
    this.scheduleSave();
    return this.publicUser(user);
  }

  recordDeath(victimUserId) {
    if (!victimUserId) return null;
    const user = this.data.users[victimUserId];
    if (!user) return null;
    user.deaths = (user.deaths || 0) + 1;
    this._syncUser(user).catch(() => {});
    this.scheduleSave();
    return this.publicUser(user);
  }

  getLeaderboard(limit = 50) {
    return Object.values(this.data.users)
      .map(u => ({
        id: u.id,
        username: u.username,
        score: u.score || 0,
        kos: u.kos || 0,
        deaths: u.deaths || 0,
        bestStreak: u.bestStreak || 0,
        torso: (u.skin && u.skin.torso) || DEFAULT_SKIN.torso,
        head: (u.skin && u.skin.head) || DEFAULT_SKIN.head
      }))
      .sort((a, b) => (b.score - a.score) || (b.kos - a.kos) || (b.bestStreak - a.bestStreak) || (a.deaths - b.deaths))
      .slice(0, limit);
  }
}

module.exports = {
  Store,
  DEFAULT_SKIN,
  DEFAULT_PREFS,
  sanitizeSkin,
  sanitizePrefs,
  isWeaponUnlocked,
  isUsernameAdmin,
  DB_FILE
};
