// Lightweight persistent JSON store for SFOTH IV accounts, custom R6 skins, and all-time scores.
// Zero native dependencies — uses Node's built-in fs + crypto.scryptSync.
// Set DATA_DIR to a mounted volume (e.g. Render Disk, Railway Volume, Fly Volume) for durability.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const DB_FILE = path.join(DATA_DIR, 'sfoth-data.json');
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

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
  rightLeg: '#1e293b'
};

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function sanitizeSkin(raw, fallback = DEFAULT_SKIN) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const pick = (k) => HEX_RE.test(String(src[k] || '')) ? String(src[k]).toLowerCase() : fallback[k];
  return {
    head: pick('head'),
    torso: pick('torso'),
    leftArm: pick('leftArm'),
    rightArm: pick('rightArm'),
    leftLeg: pick('leftLeg'),
    rightLeg: pick('rightLeg')
  };
}

function validateUsername(raw) {
  const name = String(raw || '').trim();
  if (name.length < 3 || name.length > 18) return { ok: false, error: 'Username must be 3–18 characters.' };
  if (!/^[a-zA-Z0-9_-]+$/.test(name)) return { ok: false, error: 'Username can only use letters, numbers, _ and -.' };
  return { ok: true, name, key: name.toLowerCase() };
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || typeof stored !== 'string' || !stored.includes(':')) return false;
  const [salt, keyHex] = stored.split(':');
  const derived = crypto.scryptSync(String(password), salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

class Store {
  constructor() {
    this.data = { users: {}, sessions: {} };
    this.dirty = false;
    this.saveTimer = null;
    this.load();
  }

  load() {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      if (fs.existsSync(DB_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          this.data.users = parsed.users || {};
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
    this.dirty = true;
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.flush();
    }, 250);
  }

  flush() {
    if (!this.dirty) return;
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

  pruneSessions() {
    const now = Date.now();
    let removed = false;
    for (const [tok, sess] of Object.entries(this.data.sessions)) {
      if (!sess || sess.expiresAt < now || !this.data.users[sess.userId]) {
        delete this.data.sessions[tok];
        removed = true;
      }
    }
    if (removed) this.scheduleSave();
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
    this.data.sessions[token] = {
      userId,
      expiresAt: Date.now() + SESSION_TTL_MS
    };
    this.scheduleSave();
    return token;
  }

  register(usernameRaw, passwordRaw, initialSkin) {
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

    const id = 'u_' + crypto.randomUUID().slice(0, 12);
    const user = {
      id,
      username: v.name,
      usernameKey: v.key,
      passwordHash: hashPassword(pw),
      skin: sanitizeSkin(initialSkin),
      prefs: sanitizePrefs({}),
      score: 0,
      kos: 0,
      deaths: 0,
      bestStreak: 0,
      createdAt: new Date().toISOString()
    };
    this.data.users[id] = user;
    const token = this.createSession(id);
    this.flush();
    return { ok: true, token, user: this.publicUser(user) };
  }

  login(usernameRaw, passwordRaw) {
    const v = validateUsername(usernameRaw);
    if (!v.ok) return { ok: false, error: 'Invalid username or password.' };
    const user = Object.values(this.data.users).find(u => u.usernameKey === v.key);
    if (!user || !verifyPassword(String(passwordRaw || ''), user.passwordHash)) {
      return { ok: false, error: 'Invalid username or password.' };
    }
    const token = this.createSession(user.id);
    return { ok: true, token, user: this.publicUser(user) };
  }

  logout(token) {
    if (token && this.data.sessions[token]) {
      delete this.data.sessions[token];
      this.scheduleSave();
    }
  }

  getUserByToken(token) {
    if (!token || typeof token !== 'string') return null;
    const sess = this.data.sessions[token];
    if (!sess) return null;
    if (sess.expiresAt < Date.now()) {
      delete this.data.sessions[token];
      this.scheduleSave();
      return null;
    }
    const user = this.data.users[sess.userId];
    return user || null;
  }

  updatePrefs(userId, prefsRaw) {
    const user = this.data.users[userId];
    if (!user) return null;
    user.prefs = sanitizePrefs(prefsRaw, user.prefs || DEFAULT_PREFS);
    this.scheduleSave();
    return this.publicUser(user);
  }

  updateSkin(userId, skinRaw) {
    const user = this.data.users[userId];
    if (!user) return null;
    user.skin = sanitizeSkin(skinRaw, user.skin || DEFAULT_SKIN);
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
    this.scheduleSave();
    return this.publicUser(user);
  }

  recordDeath(victimUserId) {
    if (!victimUserId) return null;
    const user = this.data.users[victimUserId];
    if (!user) return null;
    user.deaths = (user.deaths || 0) + 1;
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
  isUsernameAdmin,
  DB_FILE
};
