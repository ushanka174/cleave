// ---------------- Multiplayer WebSocket + Accounts / Skins / All-Time Leaderboard Client ----------------
window.CLEAVE_DEFAULT_SERVER_URL = '';

const NetClient = {
  ws: null,
  connected: false,
  myId: null,
  serverUrl: '',
  pingMs: null,
  serverTimeOffset: 0,
  reconnectTimer: null,
  sendAccum: 0,
  pingTimer: null,
  manualOffline: false,
  remotes: new Map(),
  chatBubbles: new Map(), // id ('self' or remoteId) -> { el, text, expiresAt }
  leaderboard: [],       // Live arena board
  globalLeaderboard: [], // Persistent all-time board
  token: null,
  user: null,

  loadToken() {
    try { this.token = localStorage.getItem('cleave_auth_token') || null; } catch (_) { this.token = null; }
    return this.token;
  },

  saveToken(tok) {
    this.token = tok || null;
    try {
      if (tok) localStorage.setItem('cleave_auth_token', tok);
      else {
        localStorage.removeItem('cleave_auth_token');
        localStorage.removeItem('cleave_auth_user');
      }
    } catch (_) {}
  },

  saveCachedUser(user) {
    try {
      if (user) localStorage.setItem('cleave_auth_user', JSON.stringify(user));
      else localStorage.removeItem('cleave_auth_user');
    } catch (_) {}
  },

  loadCachedUser() {
    try {
      const raw = localStorage.getItem('cleave_auth_user');
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  },

  getRoomCode() {
    try {
      const qp = new URLSearchParams(window.location.search).get('room');
      if (qp) {
        const clean = qp.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 16);
        if (clean) return clean;
      }
      return (localStorage.getItem('cleave_room') || 'public').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 16) || 'public';
    } catch (_) {
      return 'public';
    }
  },

  setRoomCode(code) {
    const clean = String(code || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 16) || 'public';
    try { localStorage.setItem('cleave_room', clean); } catch (_) {}
    if (this.connected) {
      this.send({ t: 'hello', token: this.token || undefined, name: this.getPlayerName(), skin: currentSkin, room: clean });
      if (typeof showToast === 'function') showToast('Joined room: ' + clean);
    }
    return clean;
  },

  getInviteLink() {
    const room = this.getRoomCode();
    return `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(room)}`;
  },

  pushKillFeed(killerName, victimName, reason, bountyClaimed) {
    const host = document.getElementById('killFeed');
    if (!host) return;
    const row = document.createElement('div');
    row.className = 'kill-feed-row';
    const k = killerName ? String(killerName) : 'Void';
    const v = String(victimName || 'Player');
    const tag = bountyClaimed ? ' <span class="kf-bounty">+150</span>' : '';
    const icon = reason === 'lunge' ? '⚡' : (killerName ? '⚔' : '↓');
    row.innerHTML = `<span class="kf-killer"></span> <span class="kf-icon">${icon}</span> <span class="kf-victim"></span>${tag}`;
    row.querySelector('.kf-killer').textContent = k;
    row.querySelector('.kf-victim').textContent = v;
    host.appendChild(row);
    while (host.children.length > 4) host.removeChild(host.firstChild);
    setTimeout(() => row.classList.add('fading'), 5000);
    setTimeout(() => { if (row.parentNode) row.remove(); }, 5800);
  },

  resolveServerUrl() {
    const params = new URLSearchParams(window.location.search);
    const qp = params.get('server');
    if (qp) {
      const normalized = this.normalizeWsUrl(qp);
      try { localStorage.setItem('cleave_server_url', normalized); } catch (_) {}
      return normalized;
    }
    try {
      const saved = localStorage.getItem('cleave_server_url');
      if (saved) return this.normalizeWsUrl(saved);
    } catch (_) {}
    if (window.CLEAVE_DEFAULT_SERVER_URL) {
      return this.normalizeWsUrl(window.CLEAVE_DEFAULT_SERVER_URL);
    }
    const proto = window.location.protocol;
    const host = window.location.host;
    if ((proto === 'http:' || proto === 'https:') && host && !host.endsWith('github.io')) {
      return (proto === 'https:' ? 'wss://' : 'ws://') + host + '/ws';
    }
    return '';
  },

  getApiBase() {
    const wsUrl = this.serverUrl || this.resolveServerUrl();
    if (!wsUrl) return '';
    return wsUrl
      .replace(/^wss:\/\//, 'https://')
      .replace(/^ws:\/\//, 'http://')
      .replace(/\/ws(\?.*)?$/, '');
  },

  normalizeWsUrl(raw) {
    let u = String(raw || '').trim();
    if (!u) return '';
    if (u.startsWith('https://')) u = 'wss://' + u.slice(8);
    else if (u.startsWith('http://')) u = 'ws://' + u.slice(7);
    else if (!u.startsWith('ws://') && !u.startsWith('wss://')) u = 'wss://' + u;
    if (!u.endsWith('/ws') && !u.includes('/ws?')) {
      u = u.replace(/\/+$/, '') + '/ws';
    }
    return u;
  },

  getPlayerName() {
    if (this.user && this.user.username) return this.user.username;
    if (this.myId) return 'Guest-' + this.myId.slice(0, 4).toUpperCase();
    return 'Guest';
  },

  setPlayerName() {
    // Guests cannot change their display name; sign up for an account to pick a username.
    return this.getPlayerName();
  },

  async apiFetch(path, options = {}) {
    const base = this.getApiBase();
    if (!base) throw new Error('No server connected. Enter a Server URL in Settings.');
    const headers = Object.assign({ 'Content-Type': 'application/json' }, options.headers || {});
    if (this.token) headers.Authorization = 'Bearer ' + this.token;
    const res = await fetch(base + path, Object.assign({}, options, { headers }));
    let data = {};
    try { data = await res.json(); } catch (_) {}
    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  },

  async register(username, password) {
    const data = await this.apiFetch('/api/register', {
      method: 'POST',
      body: JSON.stringify({ username, password, skin: currentSkin })
    });
    this.saveToken(data.token);
    this.user = data.user;
    this.saveCachedUser(data.user);
    if (data.user && data.user.skin) applyCustomSkin(data.user.skin, false);
    if (data.user && data.user.prefs && typeof applySavedPrefs === 'function') applySavedPrefs(data.user.prefs);
    if (this.connected) this.send({ t: 'hello', token: this.token });
    updateAccountUI();
    updateScoreHud();
    this.fetchGlobalLeaderboard();
    return data.user;
  },

  async login(username, password) {
    const data = await this.apiFetch('/api/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    });
    this.saveToken(data.token);
    this.user = data.user;
    this.saveCachedUser(data.user);
    if (data.user && data.user.skin) applyCustomSkin(data.user.skin, false);
    if (data.user && data.user.prefs && typeof applySavedPrefs === 'function') applySavedPrefs(data.user.prefs);
    if (this.connected) this.send({ t: 'hello', token: this.token });
    updateAccountUI();
    updateScoreHud();
    this.fetchGlobalLeaderboard();
    return data.user;
  },

  async logout() {
    try { if (this.token) await this.apiFetch('/api/logout', { method: 'POST' }); } catch (_) {}
    this.saveToken(null);
    this.user = null;
    this.saveCachedUser(null);
    player.flying = false; player.godMode = false; player.invisible = false; player.frozen = false;
    player.walkSpeed = 16; player.flySpeed = 56; player.jumpPower = 50;
    if (typeof updateAdminUI === 'function') updateAdminUI();
    if (this.connected) this.send({ t: 'logout', name: this.getPlayerName() });
    updateAccountUI();
    updateScoreHud();
  },

  async saveSkin(skin) {
    try { localStorage.setItem('cleave_custom_skin', JSON.stringify(skin)); } catch (_) {}
    if (this.connected) {
      this.send({ t: 'skin', skin });
      return Boolean(this.token && this.user);
    }
    if (this.token && this.getApiBase()) {
      const data = await this.apiFetch('/api/skin', {
        method: 'PUT',
        body: JSON.stringify({ skin })
      });
      if (data.user) {
        this.user = data.user;
        updateAccountUI();
      }
      return true;
    }
    return false;
  },

  async restoreSession() {
    this.loadToken();
    if (!this.token) return;
    // Immediately hydrate cached account info so you stay visibly signed in while server wakes up
    if (!this.user) {
      const cached = this.loadCachedUser();
      if (cached && cached.username) {
        this.user = cached;
        if (cached.skin) applyCustomSkin(cached.skin, false);
        if (cached.prefs && typeof applySavedPrefs === 'function') applySavedPrefs(cached.prefs);
        updateAccountUI();
        updateScoreHud();
      }
    }
    if (!this.getApiBase()) return;
    try {
      const data = await this.apiFetch('/api/me', { method: 'GET' });
      this.user = data.user;
      this.saveCachedUser(data.user);
      if (data.user && data.user.skin) applyCustomSkin(data.user.skin, false);
      if (data.user && data.user.prefs && typeof applySavedPrefs === 'function') applySavedPrefs(data.user.prefs);
      updateAccountUI();
      updateScoreHud();
    } catch (err) {
      // ONLY log out if the server explicitly rejected the token (401/403).
      // Keep the saved session during network blips, timeouts, or Render cold starts.
      if (err && (err.status === 401 || err.status === 403)) {
        this.saveToken(null);
        this.user = null;
        this.saveCachedUser(null);
        updateAccountUI();
      }
    }
  },

  async fetchGlobalLeaderboard() {
    if (!this.getApiBase()) return;
    try {
      const data = await this.apiFetch('/api/leaderboard', { method: 'GET' });
      if (Array.isArray(data.board)) {
        this.globalLeaderboard = data.board;
        updateLeaderboardUI();
      }
    } catch (_) {}
  },

  async savePrefs(prefs) {
    try { localStorage.setItem('cleave_prefs', JSON.stringify(prefs)); } catch (_) {}
    if (this.connected && this.user) {
      this.send({ t: 'prefs', prefs });
      return true;
    }
    if (this.token && this.getApiBase()) {
      try {
        const data = await this.apiFetch('/api/prefs', { method: 'PUT', body: JSON.stringify({ prefs }) });
        if (data.user) this.user = data.user;
        return true;
      } catch (_) {}
    }
    return false;
  },

  sendChat(text) {
    const clean = String(text || '').trim().slice(0, 140);
    if (!clean) return;
    if (this.connected) {
      this.send({ t: 'chat', text: clean });
    } else {
      // Local echo + bubble in Solo mode
      this.appendChatLine({ name: this.getPlayerName(), isAdmin: false, color: currentSkin.torso, text: clean });
      this.showBubble('self', clean);
    }
  },

  appendChatLine({ name, isAdmin, color, text, isSystem }) {
    const log = document.getElementById('chatLog');
    if (!log) return;
    const row = document.createElement('div');
    row.className = 'chat-line' + (isSystem ? ' chat-system' : '');
    if (isSystem) {
      row.textContent = text;
    } else {
      const nm = document.createElement('span');
      nm.className = 'font-extrabold mr-1';
      nm.style.color = isAdmin ? '#f5cd30' : (color || '#93c5fd');
      nm.textContent = (isAdmin ? '★ ' : '') + name + ':';
      const body = document.createElement('span');
      body.className = 'text-white break-words';
      body.textContent = text;
      row.appendChild(nm);
      row.appendChild(body);
    }
    log.appendChild(row);
    while (log.children.length > 50) log.removeChild(log.firstChild);
    log.scrollTop = log.scrollHeight;
  },

  showBubble(key, text) {
    const host = document.getElementById('chatBubbles');
    if (!host) return;
    let b = this.chatBubbles.get(key);
    if (!b) {
      const el = document.createElement('div');
      el.className = 'chat-bubble';
      host.appendChild(el);
      b = { el, text: '', expiresAt: 0 };
      this.chatBubbles.set(key, b);
    }
    b.text = String(text || '').slice(0, 120);
    b.el.textContent = b.text;
    b.el.classList.remove('fading');
    b.expiresAt = performance.now() + 5200;
  },

  setStatus(text, state) {
    const dot = document.getElementById('netDot');
    const lbl = document.getElementById('netStatus');
    const cnt = document.getElementById('netCount');
    if (lbl) lbl.textContent = state === 'online' ? String(this.remotes.size + 1) : (state === 'connecting' ? '…' : 'Solo');
    if (dot) {
      dot.className = 'w-2 h-2 rounded-full shrink-0 ' + (
        state === 'online' ? 'bg-[#22c55e]' :
        state === 'connecting' ? 'bg-[#f5cd30] animate-pulse' :
        'bg-[#64748b]'
      );
    }
    if (cnt) cnt.textContent = '';
    const sDot = document.getElementById('startNetDot');
    const sTxt = document.getElementById('startNetText');
    if (sTxt) sTxt.textContent = state === 'online' ? `${this.remotes.size + 1} online` : (state === 'connecting' ? 'Connecting' : 'Solo');
    if (sDot) {
      sDot.className = 'w-2 h-2 rounded-full shrink-0 ' + (
        state === 'online' ? 'bg-[#22c55e]' :
        state === 'connecting' ? 'bg-[#f5cd30] animate-pulse' :
        'bg-[#64748b]'
      );
    }
    const wakePill = document.getElementById('serverWakePill');
    clearTimeout(this._wakeTimer);
    if (state === 'connecting') {
      this._wakeTimer = setTimeout(() => {
        if (wakePill && !this.connected) wakePill.classList.remove('hidden');
      }, 3200);
    } else if (wakePill) {
      wakePill.classList.add('hidden');
    }
  },

  getArenaTimeSec() {
    const localSec = performance.now() * 0.001;
    return this.connected ? (localSec + this.serverTimeOffset) : localSec;
  },

  connect(overrideUrl) {
    clearTimeout(this.reconnectTimer);
    if (this.ws) {
      try { this.ws.onclose = null; this.ws.close(); } catch (_) {}
      this.ws = null;
    }
    const prevBase = this.getApiBase();
    const url = overrideUrl !== undefined ? this.normalizeWsUrl(overrideUrl) : this.resolveServerUrl();
    this.serverUrl = url;
    const nextBase = this.getApiBase();
    if (overrideUrl !== undefined && prevBase && nextBase && prevBase !== nextBase) {
      // Clear stale account token when switching to a different server
      this.saveToken(null);
      this.user = null;
    }
    this.loadToken();
    if (!url) {
      this.connected = false;
      this.setStatus('Solo', 'offline');
      updateAccountUI();
      return;
    }
    this.manualOffline = false;
    this.setStatus('Connecting…', 'connecting');
    this.restoreSession();
    this.fetchGlobalLeaderboard();

    let ws;
    try { ws = new WebSocket(url); } catch (_) {
      this.setStatus('Solo', 'offline');
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      this.connected = true;
      this.setStatus('Online', 'online');
      this.send({
        t: 'hello',
        token: this.token || undefined,
        name: this.getPlayerName(),
        skin: currentSkin,
        room: this.getRoomCode()
      });
      showToast('Connected to Arena');
      clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => {
        if (this.connected) this.send({ t: 'ping', ts: performance.now() });
      }, 5000);
    };

    ws.onmessage = (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch (_) { return; }
      this.handleMessage(msg);
    };

    ws.onclose = (ev) => {
      if (typeof VoiceChat !== 'undefined' && VoiceChat.onDisconnect) VoiceChat.onDisconnect();
      this.connected = false;
      this.myId = null;
      player.alive = true;
      clearInterval(this.pingTimer);
      this.clearRemotes();
      if (ev && (ev.code === 4000 || ev.code === 4001)) {
        // Kicked by admin or replaced by another tab — do not auto-reconnect loop
        this.manualOffline = true;
        this.setStatus('Solo', 'offline');
        if (ev.reason) showToast(ev.reason);
        return;
      }
      if (!this.manualOffline) {
        this.setStatus('Solo (retrying)', 'offline');
        this.reconnectTimer = setTimeout(() => this.connect(this.serverUrl), 4000);
      } else {
        this.setStatus('Solo', 'offline');
      }
    };

    ws.onerror = () => {};
  },

  disconnect() {
    this.manualOffline = true;
    clearTimeout(this.reconnectTimer);
    clearInterval(this.pingTimer);
    if (this.ws) {
      try { this.ws.close(); } catch (_) {}
      this.ws = null;
    }
    this.connected = false;
    this.clearRemotes();
    this.setStatus('Solo', 'offline');
  },

  send(obj) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(obj));
  },

  clearRemotes() {
    for (const r of this.remotes.values()) {
      if (r.rig && r.rig.root) scene.remove(r.rig.root);
      if (r.rig && r.rig.dispose) r.rig.dispose();
      if (r.labelEl) r.labelEl.remove();
    }
    for (const [k, b] of this.chatBubbles) { if (k !== 'self') { b.el.remove(); this.chatBubbles.delete(k); } }
    this.remotes.clear();
  },

  skinToRigLook(skin) {
    const parse = (h, def) => (typeof h === 'string' && /^#[0-9a-fA-F]{6}$/.test(h)) ? parseInt(h.slice(1), 16) : def;
    const rawFace = skin && typeof skin.face === 'string' ? skin.face.toLowerCase() : 'smile';
    const face = (typeof FACE_EXPRESSIONS !== 'undefined' && FACE_EXPRESSIONS.some(f => f.id === rawFace)) ? rawFace : 'smile';
    const rawHat = skin && typeof skin.hat === 'string' ? skin.hat.toLowerCase() : 'none';
    const hat = (typeof VALID_HATS !== 'undefined' && VALID_HATS.has(rawHat)) ? rawHat : 'none';
    const rawBack = skin && typeof skin.back === 'string' ? skin.back.toLowerCase() : 'none';
    const back = (typeof VALID_BACKS !== 'undefined' && VALID_BACKS.has(rawBack)) ? rawBack : 'none';
    return {
      head: parse(skin && skin.head, 0xfcd5b5),
      torso: parse(skin && skin.torso, 0xdc2626),
      leftArm: parse(skin && skin.leftArm, 0xfcd5b5),
      rightArm: parse(skin && skin.rightArm, 0xfcd5b5),
      leftLeg: parse(skin && skin.leftLeg, 0x1e293b),
      rightLeg: parse(skin && skin.rightLeg, 0x1e293b),
      face,
      hat,
      back
    };
  },

  createRemote(p) {
    if (p.id === this.myId || this.remotes.has(p.id)) return;
    const look = this.skinToRigLook(p.skin);
    const rig = createR6RigInstance(look);
    scene.add(rig.root);

    const host = document.getElementById('nameplates');
    let labelEl = null;
    if (host) {
      labelEl = document.createElement('div');
      labelEl.className = 'remote-plate';
      labelEl.innerHTML = `<div class="remote-name"></div><div class="remote-hp"><div class="remote-hp-fill"></div></div>`;
      labelEl.querySelector('.remote-name').textContent = (p.isAdmin ? '★ ' : '') + (p.name || 'Player');
      if (p.isAdmin) labelEl.querySelector('.remote-name').classList.add('is-admin');
      host.appendChild(labelEl);
    }

    const r = {
      id: p.id,
      name: p.name || 'Player',
      skinKey: JSON.stringify(p.skin || {}),
      rig,
      labelEl,
      pos: new THREE.Vector3(p.x, p.y, p.z),
      targetPos: new THREE.Vector3(p.x, p.y, p.z),
      vel: new THREE.Vector3(p.vx || 0, p.vy || 0, p.vz || 0),
      yaw: p.yaw || 0,
      targetYaw: p.yaw || 0,
      hp: p.hp ?? 100,
      maxHp: p.maxHp ?? 100,
      alive: p.alive !== false,
      grounded: p.grounded !== false,
      climbing: Boolean(p.climbing),
      flying: Boolean(p.flying),
      invisible: Boolean(p.invisible),
      frozen: Boolean(p.frozen),
      swordEquipped: p.swordEquipped !== false,
      emote: p.emote || null,
      emoteTimer: 0,
      attackType: null,
      attackTimer: 0,
      comboStep: 0,
      swingVfxFired: false,
      sparkVfxFired: false,
      animTime: 0,
      walkPhase: 0,
      climbPhase: 0,
      turnBank: 0,
      squash: 1,
      landDip: 0,
      hitFlash: 0,
      face: look.face,
      blinkOffset: Math.random() * 4.2
    };
    this.remotes.set(p.id, r);
    this.setStatus('Online', 'online');
  },

  removeRemote(id) {
    const r = this.remotes.get(id);
    if (!r) return;
    scene.remove(r.rig.root);
    if (r.rig && r.rig.dispose) r.rig.dispose();
    if (r.labelEl) r.labelEl.remove();
    const b = this.chatBubbles.get(id); if (b) { b.el.remove(); this.chatBubbles.delete(id); }
    this.remotes.delete(id);
    this.setStatus('Online', 'online');
  },

  applyRemoteSkin(r, skin) {
    const key = JSON.stringify(skin || {});
    if (key === r.skinKey) return;
    r.skinKey = key;
    const look = this.skinToRigLook(skin);
    r.face = look.face;
    if (r.rig.applyFaceTexture) r.rig.applyFaceTexture(look.head, look.face);
    else r.rig.applyHeadTint(look.head);
    if (r.rig.applyAccessories) r.rig.applyAccessories(look.hat, look.back);
    if (r.rig.applyWeaponSkin) r.rig.applyWeaponSkin(look.weapon || 'classic');
    r.rig.mats.torso.color.setHex(look.torso);
    r.rig.mats.leftArm.color.setHex(look.leftArm);
    r.rig.mats.rightArm.color.setHex(look.rightArm);
    r.rig.mats.leftLeg.color.setHex(look.leftLeg);
    r.rig.mats.rightLeg.color.setHex(look.rightLeg);
  },

  handleMessage(msg) {
    switch (msg.t) {
      case 'welcome': {
        this.myId = msg.id;
        if (typeof msg.serverTimeSec === 'number') {
          this.serverTimeOffset = msg.serverTimeSec - performance.now() * 0.001;
        }
        if (Array.isArray(msg.globalBoard)) this.globalLeaderboard = msg.globalBoard;
        this.clearRemotes();
        if (Array.isArray(msg.players)) {
          msg.players.forEach(p => { if (p.id !== this.myId) this.createRemote(p); });
        }
        if (msg.self) {
          player.pos.set(msg.self.x, msg.self.y, msg.self.z);
          player.yaw = msg.self.yaw || 0;
          player.targetYaw = player.yaw;
          player.hp = msg.self.hp ?? 100;
          player.alive = msg.self.alive !== false;
          updateHpHud();
        }
        this.setStatus('Online', 'online');
        updateLeaderboardUI();
        break;
      }
      case 'account_update': {
        if (msg.user) {
          this.user = msg.user;
          player.score = msg.user.score || 0;
          player.kos = msg.user.kos || 0;
          updateAccountUI();
          updateScoreHud();
        }
        break;
      }
      case 'join': {
        if (msg.player && msg.player.id !== this.myId) {
          this.createRemote(msg.player);
          showToast(msg.player.name + ' joined');
        }
        break;
      }
      case 'leave': {
        if (typeof VoiceChat !== 'undefined') VoiceChat.onPeerLeave(msg.id);
        this.removeRemote(msg.id);
        break;
      }
      case 'profile': {
        const r = this.remotes.get(msg.id);
        if (r) {
          r.name = msg.name;
          if (r.labelEl) {
            const nmEl = r.labelEl.querySelector('.remote-name');
            nmEl.textContent = (msg.isAdmin ? '★ ' : '') + msg.name;
            nmEl.classList.toggle('is-admin', Boolean(msg.isAdmin));
          }
          if (msg.skin) this.applyRemoteSkin(r, msg.skin);
        }
        break;
      }
      case 'snapshot': {
        if (typeof msg.serverTimeSec === 'number') {
          this.serverTimeOffset = msg.serverTimeSec - performance.now() * 0.001;
        }
        if (!Array.isArray(msg.players)) break;
        const seen = new Set();
        for (const p of msg.players) {
          seen.add(p.id);
          if (p.id === this.myId) {
            if (typeof p.hp === 'number' && Math.abs(p.hp - player.hp) > 1) {
              player.hp = p.hp;
              updateHpHud();
            }
            if (player.score !== p.score || player.kos !== p.kos || player.streak !== p.streak) {
              player.score = p.score || 0;
              player.kos = p.kos || 0;
              player.streak = p.streak || 0;
              updateScoreHud();
            }
            continue;
          }
          let r = this.remotes.get(p.id);
          if (!r) { this.createRemote(p); r = this.remotes.get(p.id); }
          if (!r) continue;
          r.targetPos.set(p.x, p.y, p.z);
          r.vel.set(p.vx || 0, p.vy || 0, p.vz || 0);
          r.targetYaw = p.yaw || 0;
          r.hp = p.hp ?? 100;
          r.alive = p.alive !== false;
          r.grounded = p.grounded !== false;
          r.climbing = Boolean(p.climbing);
          r.flying = Boolean(p.flying);
          r.invisible = Boolean(p.invisible);
          r.frozen = Boolean(p.frozen);
          r.swordEquipped = p.swordEquipped !== false;
          r.rig.swordPivot.visible = r.swordEquipped;
          r.rig.root.visible = r.alive && !r.invisible;
          r.emote = p.emote || null;
          if (p.skin) this.applyRemoteSkin(r, p.skin);
        }
        for (const id of Array.from(this.remotes.keys())) {
          if (!seen.has(id)) this.removeRemote(id);
        }
        if (typeof refreshAdminTargets === 'function') refreshAdminTargets();
        break;
      }
      case 'attack': {
        const r = this.remotes.get(msg.id);
        if (!r || !r.alive || !r.swordEquipped) break;
        r.attackType = msg.kind === 'lunge' ? 'lunge' : 'slash';
        r.comboStep = msg.comboStep || 0;
        r.attackTimer = 0;
        r.swingVfxFired = false;
        r.sparkVfxFired = false;
        if (typeof msg.yaw === 'number') r.targetYaw = msg.yaw;
        break;
      }
      case 'correct': {
        if (Number.isFinite(msg.x) && Number.isFinite(msg.y) && Number.isFinite(msg.z)) {
          player.pos.set(msg.x, msg.y, msg.z);
          player.vel.set(msg.vx || 0, msg.vy || 0, msg.vz || 0);
          player.lungeVelX = 0;
          player.lungeVelZ = 0;
        }
        break;
      }
      case 'hit': {
        if ((msg.attackerId === this.myId || msg.targetId === this.myId) && msg.crit) {
          window._hitstopUntil = performance.now() + 38;
        }
        const isMe = msg.targetId === this.myId;
        if (isMe) {
          player.hp = msg.hp;
          player.lastHurtTime = performance.now() * 0.001;
          player.hitFlash = 0.14;
          player.lungeVelX += msg.kbX || 0;
          player.lungeVelZ += msg.kbZ || 0;
          updateHpHud();
          camState.trauma = Math.min(0.28, (camState.trauma || 0) + (msg.crit ? 0.18 : 0.1));
          AudioFX.hit();
          spawnDamageNumber(player.pos.clone().add(new THREE.Vector3(0, 4.5, 0)), '-' + msg.dmg, msg.crit);
        } else {
          const r = this.remotes.get(msg.targetId);
          if (r) {
            r.hp = msg.hp;
            r.hitFlash = 0.14;
            spawnDamageNumber(r.pos.clone().add(new THREE.Vector3(0, 4.5, 0)), '-' + msg.dmg, msg.crit);
            if (msg.attackerId === this.myId) AudioFX.hit();
          }
        }
        break;
      }
      case 'ko': {
        this.pushKillFeed(msg.killerName, msg.victimName, msg.reason, msg.bountyClaimed);
        if (msg.bountyClaimed && typeof showToast === 'function') {
          showToast(`${msg.killerName} claimed ${msg.victimName}'s BOUNTY (+${msg.bountyClaimed})!`);
        }
        if (msg.victimId === this.myId) {
          player.hp = 0;
          player.alive = false;
          player.streak = 0;
          player.attackType = null;
          player.emote = null;
          if (typeof spawnDeathRagdoll === 'function') {
            let imp = null;
            if (msg.killerId) {
              const k = this.remotes.get(msg.killerId);
              if (k) {
                const dx = player.pos.x - k.pos.x;
                const dz = player.pos.z - k.pos.z;
                const d = Math.hypot(dx, dz) || 1;
                imp = { x: (dx / d) * 26, y: 20, z: (dz / d) * 26 };
              }
            }
            spawnDeathRagdoll(player.pos, player.yaw, currentSkin, imp, player.vel);
          }
          if (playerRig && playerRig.root) playerRig.root.visible = false;
          player.vel.set(0, 0, 0);
          player.lungeVelX = 0;
          player.lungeVelZ = 0;
          updateHpHud();
          updateScoreHud();
          showToast(msg.killerName ? `KO'd by ${msg.killerName}` : 'Fell off the Heights!');
          AudioFX.ko();
        } else {
          const r = this.remotes.get(msg.victimId);
          if (r) {
            r.alive = false;
            r.rig.root.visible = false;
            if (typeof spawnDeathRagdoll === 'function') {
              let imp = null;
              const kPos = (msg.killerId === this.myId) ? player.pos : (msg.killerId ? this.remotes.get(msg.killerId)?.pos : null);
              if (kPos) {
                const dx = r.pos.x - kPos.x;
                const dz = r.pos.z - kPos.z;
                const d = Math.hypot(dx, dz) || 1;
                imp = { x: (dx / d) * 28, y: 22, z: (dz / d) * 28 };
              }
              spawnDeathRagdoll(r.pos, r.yaw || 0, r.skin, imp, { x: 0, y: 0, z: 0 });
            }
            spawnParticles(r.pos.clone().add(new THREE.Vector3(0, 2.2, 0)), 0xfde047, 14, 11);
          }
          if (msg.killerId === this.myId) {
            const pts = msg.awarded ? ` +${msg.awarded} pts` : '';
            showToast(`KO!${pts} (${msg.victimName})`);
            AudioFX.ko();
          }
        }
        break;
      }
      case 'respawn': {
        if (msg.id === this.myId) {
          respawnPlayer(false, true, msg);
        } else {
          const r = this.remotes.get(msg.id);
          if (r) {
            r.alive = true;
            r.hp = msg.hp ?? 100;
            r.pos.set(msg.x, msg.y, msg.z);
            r.targetPos.set(msg.x, msg.y, msg.z);
            r.rig.root.visible = true;
            spawnParticles(r.pos.clone().add(new THREE.Vector3(0, 2, 0)), 0xfde047, 8, 7);
          }
        }
        break;
      }
      case 'leaderboard': {
        this.leaderboard = Array.isArray(msg.board) ? msg.board : [];
        updateLeaderboardUI();
        break;
      }
      case 'global_leaderboard': {
        this.globalLeaderboard = Array.isArray(msg.board) ? msg.board : [];
        updateLeaderboardUI();
        break;
      }
      case 'vc_peers': {
        if (typeof VoiceChat !== 'undefined') VoiceChat.onPeers(msg.ids);
        break;
      }
      case 'vc_join': {
        if (typeof VoiceChat !== 'undefined') VoiceChat.onPeerJoin(msg.id);
        break;
      }
      case 'vc_leave': {
        if (typeof VoiceChat !== 'undefined') VoiceChat.onPeerLeave(msg.id);
        break;
      }
      case 'vc_signal': {
        if (typeof VoiceChat !== 'undefined') VoiceChat.onSignal(msg.from, msg.kind, msg.data);
        break;
      }
      case 'vc_speaking': {
        const rem = this.remotes.get(msg.id);
        if (rem) rem.voiceSpeaking = Boolean(msg.speaking);
        break;
      }
      case 'clash': {
        const pos = new THREE.Vector3(msg.x || player.pos.x, msg.y || (player.pos.y + 3), msg.z || player.pos.z);
        if (typeof spawnParticles === 'function') {
          spawnParticles(pos, 0xfde047, 16, 16);
          spawnParticles(pos, 0xffffff, 10, 12);
        }
        if (typeof AudioFX !== 'undefined' && AudioFX.playClash) AudioFX.playClash();
        else if (typeof AudioFX !== 'undefined' && AudioFX.playHit) AudioFX.playHit(true);
        if (msg.attackerId === this.myId || msg.targetId === this.myId) {
          window._hitstopUntil = performance.now() + 48;
          camState.trauma = Math.min(0.32, (camState.trauma || 0) + 0.16);
          const sign = msg.attackerId === this.myId ? -1 : 1;
          player.vel.x += (msg.kbX || 0) * sign;
          player.vel.z += (msg.kbZ || 0) * sign;
          player.vel.y = Math.max(player.vel.y, 10);
          if (typeof showToast === 'function') showToast(msg.kind === 'parry' ? 'PARRIED!' : 'CLASH!');
        }
        break;
      }
      case 'parry': {
        const rem = this.remotes.get(msg.id);
        if (rem) rem.parryTimer = 0.4;
        break;
      }
      case 'emote': {
        const rem = this.remotes.get(msg.id);
        if (rem) { rem.emote = msg.name || null; rem.emoteTimer = 0; }
        break;
      }
      case 'chat': {
        this.appendChatLine({ name: msg.name, isAdmin: msg.isAdmin, color: msg.color, text: msg.text });
        this.showBubble(msg.id === this.myId ? 'self' : msg.id, msg.text);
        break;
      }
      case 'system': {
        this.appendChatLine({ isSystem: true, text: msg.text });
        break;
      }
      case 'announce': {
        showToast(`[ADMIN ${msg.from}]: ${msg.text}`);
        break;
      }
      case 'admin_state': {
        if (msg.flying !== undefined) player.flying = Boolean(msg.flying);
        if (msg.godMode !== undefined) player.godMode = Boolean(msg.godMode);
        if (msg.invisible !== undefined) player.invisible = Boolean(msg.invisible);
        if (msg.frozen !== undefined) player.frozen = Boolean(msg.frozen);
        if (msg.walkSpeed !== undefined) player.walkSpeed = Number(msg.walkSpeed) || 16;
        if (msg.flySpeed !== undefined) player.flySpeed = Number(msg.flySpeed) || 56;
        if (msg.jumpPower !== undefined) player.jumpPower = Number(msg.jumpPower) || 50;
        if (typeof updateAdminUI === 'function') updateAdminUI();
        break;
      }
      case 'smite_fx': {
        spawnParticles(new THREE.Vector3(msg.x, msg.y + 4, msg.z), 0xfde047, 24, 18);
        spawnParticles(new THREE.Vector3(msg.x, msg.y + 8, msg.z), 0xffffff, 18, 12);
        camState.trauma = Math.min(0.32, (camState.trauma || 0) + 0.22);
        break;
      }
      case 'pong': {
        this.pingMs = Math.max(0, Math.round(performance.now() - msg.ts));
        if (typeof msg.serverTimeSec === 'number') {
          this.serverTimeOffset = msg.serverTimeSec - performance.now() * 0.001;
        }
        break;
      }
      case 'error': {
        if (msg.message) showToast(msg.message);
        break;
      }
    }
  },

  update(dt) {
    if (typeof VoiceChat !== 'undefined' && VoiceChat.enabled && typeof player !== 'undefined') {
      VoiceChat.updateProximity(player.pos, this.remotes);
    }
    if (this.connected) {
      this.sendAccum += dt;
      if (this.sendAccum >= 0.05) {
        this.sendAccum = 0;
        this.send({
          t: 'state',
          x: player.pos.x, y: player.pos.y, z: player.pos.z,
          vx: player.vel.x, vy: player.vel.y, vz: player.vel.z,
          yaw: player.yaw,
          grounded: player.grounded,
          climbing: player.climbing,
          flying: Boolean(player.flying),
          swordEquipped: player.swordEquipped,
          emote: player.emote
        });
      }
    }

    const lerpK = Math.min(1, 14 * dt);
    if (camera) camera.updateMatrixWorld();
    const tmpV = new THREE.Vector3();

    for (const r of this.remotes.values()) {
      if (r.pos.distanceToSquared(r.targetPos) > 100) r.pos.copy(r.targetPos);
      else r.pos.lerp(r.targetPos, lerpK);

      let diff = r.targetYaw - r.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      r.yaw += diff * Math.min(1, 16 * dt);

      animateEntityRig(r, r.rig, dt);

      if (r.labelEl) {
        if (!r.alive || r.invisible || !camera) {
          r.labelEl.style.display = 'none';
        } else {
          tmpV.set(r.pos.x, r.pos.y + 5.75, r.pos.z).project(camera);
          if (tmpV.z > 1 || tmpV.z < -1) {
            r.labelEl.style.display = 'none';
          } else {
            r.labelEl.style.display = 'flex';
            r.labelEl.style.left = ((tmpV.x * 0.5 + 0.5) * window.innerWidth) + 'px';
            r.labelEl.style.top = ((-tmpV.y * 0.5 + 0.5) * window.innerHeight) + 'px';
            const fill = r.labelEl.querySelector('.remote-hp-fill');
            const pct = Math.max(0, Math.min(100, (r.hp / r.maxHp) * 100));
            fill.style.width = pct + '%';
            fill.style.background = pct > 55 ? '#22c55e' : pct > 28 ? '#f5cd30' : '#ef4444';
            const nameEl = r.labelEl.querySelector('.remote-name');
            if (nameEl) {
              const crown = (r.streak >= 5) ? '👑 ' : '';
              const mic = r.voiceSpeaking ? ' ●' : '';
              const baseName = r.name || 'Player';
              const want = crown + baseName + mic;
              if (nameEl.textContent !== want) nameEl.textContent = want;
              nameEl.classList.toggle('speaking-name', Boolean(r.voiceSpeaking));
            }
          }
        }
      }
    }
    // Update Roblox-style floating chat bubbles (self + remotes)
    const nowMs = performance.now();
    for (const [key, b] of this.chatBubbles) {
      const remaining = b.expiresAt - nowMs;
      if (remaining <= 0) {
        b.el.remove();
        this.chatBubbles.delete(key);
        continue;
      }
      if (remaining < 700) b.el.classList.add('fading');
      const ent = key === 'self' ? player : this.remotes.get(key);
      if (!ent || !camera || (key !== 'self' && (!ent.alive || ent.invisible))) {
        b.el.style.display = 'none';
        continue;
      }
      tmpV.set(ent.pos.x, ent.pos.y + 6.75, ent.pos.z).project(camera);
      if (tmpV.z > 1 || tmpV.z < -1) {
        b.el.style.display = 'none';
      } else {
        b.el.style.display = 'block';
        b.el.style.left = ((tmpV.x * 0.5 + 0.5) * window.innerWidth) + 'px';
        b.el.style.top = ((-tmpV.y * 0.5 + 0.5) * window.innerHeight) + 'px';
      }
    }
  },

  sendStateNow() {
    if (!this.connected) return;
    this.sendAccum = 0;
    this.send({
      t: 'state',
      x: player.pos.x, y: player.pos.y, z: player.pos.z,
      vx: player.vel.x, vy: player.vel.y, vz: player.vel.z,
      yaw: player.yaw,
      grounded: player.grounded,
      climbing: player.climbing,
      flying: Boolean(player.flying),
      swordEquipped: player.swordEquipped,
      emote: player.emote
    });
  },

  sendAttack(kind, comboStep, yaw) {
    if (this.connected) this.send({ t: 'attack', kind, comboStep, yaw });
  },

  sendRespawn() {
    if (this.connected) this.send({ t: 'respawn' });
  }
};
