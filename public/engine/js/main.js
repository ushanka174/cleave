// UI helpers, combat triggers, input binding, main loop, and bootstrap
    function showToast(msg) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.classList.remove('opacity-0', '-translate-y-1');
      el.classList.add('opacity-100', 'translate-y-0');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        el.classList.remove('opacity-100', 'translate-y-0');
        el.classList.add('opacity-0', '-translate-y-1');
      }, 1500);
    }


    let lbMode = 'live';
    window.inStartMenu = true;
    let currentSkin = {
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
    const isSelectableFace = (id) => typeof id === 'string' && typeof FACE_EXPRESSIONS !== 'undefined' && FACE_EXPRESSIONS.some(f => f.id === id);
    const isValidHat = (id) => typeof id === 'string' && typeof VALID_HATS !== 'undefined' && VALID_HATS.has(id);
    const isValidBack = (id) => typeof id === 'string' && typeof VALID_BACKS !== 'undefined' && VALID_BACKS.has(id);
    const isValidWeapon = (id) => typeof id === 'string' && typeof VALID_WEAPONS !== 'undefined' && VALID_WEAPONS.has(id);
    try {
      const savedSkin = JSON.parse(localStorage.getItem('cleave_custom_skin') || 'null');
      if (savedSkin && typeof savedSkin === 'object') {
        ['head','torso','leftArm','rightArm','leftLeg','rightLeg'].forEach(k => {
          if (typeof savedSkin[k] === 'string' && /^#[0-9a-fA-F]{6}$/.test(savedSkin[k])) {
            currentSkin[k] = savedSkin[k].toLowerCase();
          }
        });
        if (isSelectableFace(savedSkin.face)) currentSkin.face = savedSkin.face;
        if (isValidHat(savedSkin.hat)) currentSkin.hat = savedSkin.hat;
        if (isValidBack(savedSkin.back)) currentSkin.back = savedSkin.back;
        if (isValidWeapon(savedSkin.weapon)) currentSkin.weapon = savedSkin.weapon;
      }
    } catch (_) {}

    function hexToInt(hex, fallback) {
      return (typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex)) ? parseInt(hex.slice(1), 16) : fallback;
    }

    function syncSkinPickers() {
      ['head','torso','leftArm','rightArm','leftLeg','rightLeg'].forEach(part => {
        const el = document.getElementById('skin_' + part);
        if (el) el.value = currentSkin[part];
      });
      document.querySelectorAll('[data-face-id]').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-face-id') === currentSkin.face);
      });
      document.querySelectorAll('[data-hat-id]').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-hat-id') === currentSkin.hat);
      });
      document.querySelectorAll('[data-back-id]').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-back-id') === currentSkin.back);
      });
      document.querySelectorAll('[data-weapon-id]').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-weapon-id') === currentSkin.weapon);
      });
      const sw = document.getElementById('lookSwatch');
      if (sw) sw.style.background = currentSkin.torso;
    }

    function applyCustomSkin(skin, persistLocal = true) {
      if (!skin || typeof skin !== 'object') return;
      ['head','torso','leftArm','rightArm','leftLeg','rightLeg'].forEach(k => {
        if (typeof skin[k] === 'string' && /^#[0-9a-fA-F]{6}$/.test(skin[k])) {
          currentSkin[k] = skin[k].toLowerCase();
        }
      });
      if (isSelectableFace(skin.face)) currentSkin.face = skin.face;
      if (isValidHat(skin.hat)) currentSkin.hat = skin.hat;
      if (isValidBack(skin.back)) currentSkin.back = skin.back;
      if (isValidWeapon(skin.weapon)) currentSkin.weapon = skin.weapon;
      if (typeof player !== 'undefined') player.face = currentSkin.face;
      if (playerRig) {
        if (playerRig.applyFaceTexture) playerRig.applyFaceTexture(hexToInt(currentSkin.head, 0xfcd5b5), currentSkin.face);
        else playerRig.applyHeadTint(hexToInt(currentSkin.head, 0xfcd5b5));
        if (playerRig.applyAccessories) playerRig.applyAccessories(currentSkin.hat, currentSkin.back);
        if (playerRig.applyWeaponSkin) playerRig.applyWeaponSkin(currentSkin.weapon);
        playerRig.mats.torso.color.setHex(hexToInt(currentSkin.torso, 0xdc2626));
        playerRig.mats.leftArm.color.setHex(hexToInt(currentSkin.leftArm, 0xfcd5b5));
        playerRig.mats.rightArm.color.setHex(hexToInt(currentSkin.rightArm, 0xfcd5b5));
        playerRig.mats.leftLeg.color.setHex(hexToInt(currentSkin.leftLeg, 0x1e293b));
        playerRig.mats.rightLeg.color.setHex(hexToInt(currentSkin.rightLeg, 0x1e293b));
      }
      if (persistLocal) {
        try { localStorage.setItem('cleave_custom_skin', JSON.stringify(currentSkin)); } catch (_) {}
      }
      syncSkinPickers();
    }

    function applyLook(index) {
      const look = LOOKS[index];
      const toHex = n => '#' + n.toString(16).padStart(6, '0');
      applyCustomSkin({
        head: toHex(look.head),
        torso: toHex(look.torso),
        leftArm: toHex(look.leftArm),
        rightArm: toHex(look.rightArm),
        leftLeg: toHex(look.leftLeg),
        rightLeg: toHex(look.rightLeg),
        face: currentSkin.face,
        hat: currentSkin.hat,
        back: currentSkin.back,
        weapon: currentSkin.weapon
      }, true);
      const lt = document.getElementById('lookText');
      if (lt) lt.textContent = look.name;
    }

    let gfxQuality = 'high';
    let _shadowFrame = 0;

    function applyGraphicsQuality(q, silent) {
      const mode = (q === 'fast' || q === 'balanced' || q === 'high') ? q : 'balanced';
      gfxQuality = mode;
      const mtb = document.getElementById('musicToggleBtn');
      if (mtb && typeof MusicEngine !== 'undefined') {
        const syncMusicBtn = () => {
          mtb.textContent = MusicEngine.enabled ? 'On' : 'Off';
          mtb.classList.toggle('active', MusicEngine.enabled);
        };
        syncMusicBtn();
        mtb.addEventListener('click', () => {
          if (typeof AudioFX !== 'undefined' && AudioFX.unlock) AudioFX.unlock();
          MusicEngine.setEnabled(!MusicEngine.enabled);
          syncMusicBtn();
          if (typeof showToast === 'function') showToast('Music: ' + (MusicEngine.enabled ? 'On' : 'Off'));
        });
      }
      const gqb = document.getElementById('gfxQualityBtn');
      const labels = { fast: 'Fast', balanced: 'Balanced', high: 'High' };
      if (gqb) {
        gqb.textContent = labels[mode];
        gqb.classList.toggle('active', mode === 'fast');
      }
      const gp = (typeof GameConfig !== 'undefined' && GameConfig.graphics && GameConfig.graphics[mode]) ? GameConfig.graphics[mode] : null;
      if (renderer) {
        const rawDpr = window.devicePixelRatio || 1;
        const cap = gp ? gp.dprCap : (mode === 'fast' ? 1.5 : (mode === 'balanced' ? 2.0 : 0));
        const targetDpr = cap > 0 ? Math.min(rawDpr, cap) : rawDpr;
        renderer.setPixelRatio(targetDpr);
        renderer.setSize(window.innerWidth, window.innerHeight);
        const soft = gp ? Boolean(gp.shadowSoft) : (mode === 'high');
        renderer.shadowMap.type = soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
        renderer.shadowMap.autoUpdate = gp ? (gp.shadowStride <= 1) : (mode === 'high');
        renderer.shadowMap.needsUpdate = true;
      }
      if (typeof PostFX !== 'undefined') {
        PostFX.enabled = gp ? Boolean(gp.postFx) : (mode === 'high');
        if (PostFX.enabled && PostFX.ready) PostFX.resize(window.innerWidth, window.innerHeight);
      }
      if (typeof setWorldQuality === 'function') {
        setWorldQuality(mode);
      }
      if (!silent && typeof showToast === 'function') {
        showToast('Graphics: ' + labels[mode]);
      }
    }

    function applySavedPrefs(prefs) {
      if (!prefs || typeof prefs !== 'object') return;
      if (prefs.autoJumpMode === 'auto' || prefs.autoJumpMode === 'on' || prefs.autoJumpMode === 'off') {
        player.autoJumpMode = prefs.autoJumpMode;
        const ajb = document.getElementById('autoJumpBtn');
        const labels = { auto: 'Auto', on: 'On', off: 'Off' };
        if (ajb) {
          ajb.textContent = labels[player.autoJumpMode];
          ajb.classList.toggle('active', player.autoJumpMode === 'on');
        }
      }
      if (typeof prefs.forceShowJoy === 'boolean') {
        touch.forceShow = prefs.forceShowJoy;
        const tw = document.getElementById('touchControls');
        const jt = document.getElementById('joyToggleBtn');
        if (tw) tw.classList.toggle('force-show', touch.forceShow);
        if (jt) {
          jt.textContent = touch.forceShow ? 'On' : 'Auto';
          jt.classList.toggle('active', touch.forceShow);
        }
      }
      if (typeof prefs.muted === 'boolean') {
        AudioFX.setMuted(prefs.muted);
        const onI = document.getElementById('soundOnIcon');
        const offI = document.getElementById('soundOffIcon');
        if (onI) onI.classList.toggle('hidden', prefs.muted);
        if (offI) offI.classList.toggle('hidden', !prefs.muted);
      }
      if (typeof prefs.camDist === 'number' && Number.isFinite(prefs.camDist)) {
        camState.targetDist = THREE.MathUtils.clamp(prefs.camDist, 7, 36);
      }
      if (prefs.gfxQuality === 'fast' || prefs.gfxQuality === 'balanced' || prefs.gfxQuality === 'high') {
        applyGraphicsQuality(prefs.gfxQuality, true);
      }
    }

    function saveCurrentPrefs() {
      const prefs = {
        autoJumpMode: player.autoJumpMode,
        forceShowJoy: Boolean(touch.forceShow),
        muted: Boolean(AudioFX.muted),
        camDist: Number(camState.targetDist.toFixed(1)),
        gfxQuality
      };
      if (typeof NetClient !== 'undefined') NetClient.savePrefs(prefs);
      else try { localStorage.setItem('cleave_prefs', JSON.stringify(prefs)); } catch (_) {}
    }

    function refreshAdminTargets() {
      const sel = document.getElementById('adminTargetSelect');
      if (!sel || typeof NetClient === 'undefined') return;
      const prev = sel.value;
      const remotes = Array.from(NetClient.remotes.values());
      if (!remotes.length) {
        if (sel.options.length !== 1 || sel.options[0].value !== '') {
          sel.innerHTML = '<option value="">No other players</option>';
        }
        return;
      }
      const sig = remotes.map(r => r.id + ':' + r.name + (r.frozen ? ':F' : '')).join('|');
      if (sel.dataset.sig === sig) return;
      sel.dataset.sig = sig;
      sel.innerHTML = '';
      remotes.forEach(r => {
        const opt = document.createElement('option');
        opt.value = r.id;
        opt.textContent = r.name + (r.frozen ? ' [Frozen]' : '');
        sel.appendChild(opt);
      });
      if (prev && remotes.some(r => r.id === prev)) sel.value = prev;
    }

    function updateAdminUI() {
      const isAdmin = Boolean(typeof NetClient !== 'undefined' && NetClient.user && NetClient.user.isAdmin);
      const btn = document.getElementById('adminBtn');
      const panel = document.getElementById('adminPanel');
      if (btn) btn.classList.toggle('hidden', !isAdmin);
      if (panel && !isAdmin) panel.classList.add('hidden');
      const flyBtn = document.getElementById('adminFlyBtn');
      const godBtn = document.getElementById('adminGodBtn');
      const invisBtn = document.getElementById('adminInvisBtn');
      if (flyBtn) {
        flyBtn.classList.toggle('active', Boolean(player.flying));
        flyBtn.textContent = player.flying ? 'Fly: ON (G)' : 'Fly: OFF (G)';
      }
      if (godBtn) {
        godBtn.classList.toggle('active', Boolean(player.godMode));
        godBtn.textContent = player.godMode ? 'God: ON' : 'God: OFF';
      }
      if (invisBtn) {
        invisBtn.classList.toggle('active', Boolean(player.invisible));
        invisBtn.textContent = player.invisible ? 'Invis: ON' : 'Invis: OFF';
      }
      document.querySelectorAll('[data-admin-speed]').forEach(b => {
        b.classList.toggle('active', Number(b.getAttribute('data-admin-speed')) === (player.walkSpeed || 16));
      });
      document.querySelectorAll('[data-admin-flyspeed]').forEach(b => {
        b.classList.toggle('active', Number(b.getAttribute('data-admin-flyspeed')) === (player.flySpeed || 56));
      });
      document.querySelectorAll('[data-admin-jp]').forEach(b => {
        b.classList.toggle('active', Number(b.getAttribute('data-admin-jp')) === (player.jumpPower || 50));
      });
      refreshAdminTargets();
    }

    async function toggleFullscreen() {
      const doc = document;
      const el = doc.documentElement;
      const isFs = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
      try {
        if (!isFs) {
          if (el.requestFullscreen) await el.requestFullscreen();
          else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
          if (screen.orientation && screen.orientation.lock) {
            screen.orientation.lock('landscape').catch(() => {});
          }
        } else {
          if (doc.exitFullscreen) await doc.exitFullscreen();
          else if (doc.webkitExitFullscreen) doc.webkitExitFullscreen();
        }
      } catch (_) {
        showToast('Fullscreen unavailable');
      }
    }

    function updateAccountUI() {
      const u = (typeof NetClient !== 'undefined') ? NetClient.user : null;
      const loggedOutBox = document.getElementById('authLoggedOut');
      const loggedInBox = document.getElementById('authLoggedIn');
      const accBtnText = document.getElementById('accountBtnText');

      if (typeof updateAdminUI === 'function') updateAdminUI();
      const sUser = document.getElementById('startUserText');
      const sSkin = document.getElementById('startSkinState');
      if (sUser) sUser.textContent = u ? u.username : 'Guest';
      if (sSkin) sSkin.textContent = u ? 'Synced' : 'Local';
      if (u) {
        if (loggedOutBox) loggedOutBox.classList.add('hidden');
        if (loggedInBox) loggedInBox.classList.remove('hidden');
        if (accBtnText) accBtnText.textContent = u.username;
        const setT = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
        setT('accUsername', u.username);
        setT('accScore', u.score || 0);
        setT('accKos', u.kos || 0);
        setT('accDeaths', u.deaths || 0);
        setT('accBestStreak', u.bestStreak || 0);
      } else {
        if (loggedOutBox) loggedOutBox.classList.remove('hidden');
        if (loggedInBox) loggedInBox.classList.add('hidden');
        if (accBtnText) accBtnText.textContent = 'Account / Skin';
      }
    }


    function updateHpHud() {
      const pct = Math.max(0, Math.min(100, (player.hp / player.maxHp) * 100));
      document.getElementById('hpText').textContent = Math.ceil(player.hp);
      const fill = document.getElementById('hpFill');
      fill.style.width = pct + '%';
      fill.style.background = pct > 55 ? '#22c55e' : pct > 28 ? '#f5cd30' : '#ef4444';
    }

    function updateScoreHud() {
      const scEl = document.getElementById('scoreText');
      const kEl = document.getElementById('koText');
      const sEl = document.getElementById('streakText');
      const sc = (typeof NetClient !== 'undefined' && NetClient.user) ? (NetClient.user.score || 0) : (player.score || 0);
      if (scEl) scEl.textContent = String(sc);
      if (kEl) kEl.textContent = String(player.kos || 0);
      if (sEl) sEl.textContent = String(player.streak || 0);
    }

    function updateLeaderboardUI() {
      const list = document.getElementById('lbList');
      if (!list) return;
      const isGlobal = lbMode === 'alltime';
      const tabAll = document.getElementById('lbTabAll');
      const tabLive = document.getElementById('lbTabLive');
      if (tabAll) tabAll.classList.toggle('active', isGlobal);
      if (tabLive) tabLive.classList.toggle('active', !isGlobal);

      const board = (typeof NetClient !== 'undefined')
        ? (isGlobal ? NetClient.globalLeaderboard : NetClient.leaderboard)
        : [];
      if (!board.length) {
        list.innerHTML = isGlobal
          ? '<div class="text-[11px] text-[#98a2b3]">No saved accounts yet. Connect & sign up to claim #1!</div>'
          : '<div class="text-[11px] text-[#98a2b3]">Solo Mode — connect to a server for live PvP.</div>';
        return;
      }
      list.innerHTML = '';
      board.slice(0, 15).forEach((row, i) => {
        const isMe = (typeof NetClient !== 'undefined') && (
          isGlobal ? (NetClient.user && row.id === NetClient.user.id) : (row.id === NetClient.myId)
        );
        const div = document.createElement('div');
        div.className = 'flex items-center justify-between gap-2 text-[12px] py-0.5' + (isMe ? ' text-[#f5cd30] font-bold' : '');
        const left = document.createElement('span');
        left.className = 'flex items-center gap-1.5 min-w-0';
        const sw = document.createElement('span');
        sw.className = 'w-2.5 h-2.5 rounded-[2px] border border-black/50 shrink-0';
        sw.style.background = (typeof row.torso === 'string' && /^#[0-9a-fA-F]{6}$/.test(row.torso)) ? row.torso : '#dc2626';
        const nm = document.createElement('span');
        nm.className = 'truncate max-w-[115px]';
        nm.textContent = `${i + 1}. ${isGlobal ? row.username : row.name}`;
        left.appendChild(sw);
        left.appendChild(nm);

        const right = document.createElement('span');
        right.className = 'tabular-nums text-[#d0d5dd] shrink-0 text-[11px]';
        right.textContent = `${row.score || 0} pts · ${row.kos || 0} KO`;
        div.appendChild(left);
        div.appendChild(right);
        list.appendChild(div);
      });
    }

    function respawnPlayer(wasKO = false, fromServer = false, spawn = null) {
      if (wasKO && typeof spawnDeathRagdoll === 'function') {
        spawnDeathRagdoll(player.pos, player.yaw, currentSkin, null, player.vel);
      }
      if (playerRig && playerRig.root) playerRig.root.visible = true;
      if (!fromServer && typeof NetClient !== 'undefined' && NetClient.connected) {
        NetClient.sendRespawn();
        return;
      }
      if (spawn && Number.isFinite(spawn.x) && Number.isFinite(spawn.y) && Number.isFinite(spawn.z)) {
        player.pos.set(spawn.x, spawn.y, spawn.z);
      } else {
        player.pos.copy(ARENA_SPAWN);
      }
      const nextYaw = (spawn && Number.isFinite(spawn.yaw)) ? spawn.yaw : 0;
      player.vel.set(0, 0, 0);
      player.lungeVelX = 0; player.lungeVelZ = 0;
      player.yaw = nextYaw; player.targetYaw = nextYaw; player.turnBank = 0;
      player.hp = player.maxHp;
      player.alive = true;
      player.voidReported = false;
      player.attackType = null; player.emote = null; player.climbing = false;
      if (wasKO) player.streak = 0;
      updateHpHud();
      if (player.swordEquipped) AudioFX.respawn();
      camState.anchor.set(player.pos.x, player.pos.y + 3.6, player.pos.z);
      camState.focus.copy(camState.anchor);
      camState.lookAhead.set(0, 0, 0);
      camState.collisionDist = camState.targetDist;
      camState.trauma = 0;
      spawnParticles(player.pos.clone().add(new THREE.Vector3(0, 2, 0)), 0xfde047, 10, 7);
    }

    function toggleSwordEquip(forceState) {
      AudioFX.unlock();
      const next = (typeof forceState === 'boolean') ? forceState : !player.swordEquipped;
      if (next === player.swordEquipped) return;
      player.swordEquipped = next;
      if (playerRig && playerRig.swordPivot) {
        playerRig.swordPivot.visible = false;
      }
      if (!next) {
        player.attackType = null;
        player.attackTimer = 0;
      } else {
        AudioFX.unsheath();
      }
      document.getElementById('attackBtn').classList.toggle('active', next);
      const tSlash = document.getElementById('tSlash');
      if (tSlash) {
        tSlash.style.opacity = next ? '1' : '0.4';
      }
      if (typeof NetClient !== 'undefined' && NetClient.connected) NetClient.sendStateNow();
      showToast(next ? 'Sword Equipped' : 'Sword Unequipped');
    }

    function triggerPlayerAttack() {
      AudioFX.unlock();
      if (player.alive === false || !player.swordEquipped || player.climbing) return;
      if (player.attackCooldown > 0) return;
      const now = performance.now();
      const isDouble = (now - player.lastClickTime) < 440;
      player.lastClickTime = now;
      player.emote = null;
      updateEmoteButtons();
      // Alternate forehand (0) and backhand (1) cuts within a 0.95s combo window.
      if (!isDouble) {
        player.comboStep = (now - player.lastSlashTime) < 950 ? (player.comboStep + 1) % 2 : 0;
      }
      player.lastSlashTime = now;
      player.attackType = isDouble ? 'lunge' : 'slash';
      player.attackTimer = 0;
      player.swingVfxFired = false;
      player.sparkVfxFired = false;
      player.attackCooldown = isDouble ? COMBAT.LUNGE_COOLDOWN_S : COMBAT.SLASH_COOLDOWN_S;
      if (isDouble) {
        player.lungeVelX = Math.sin(player.yaw) * 18;
        player.lungeVelZ = Math.cos(player.yaw) * 18;
        if (player.grounded) spawnGroundDust(player.pos, player.yaw);
        camState.trauma = Math.min(0.18, (camState.trauma || 0) + 0.14);
        AudioFX.lunge();
      } else {
        AudioFX.slash();
      }
      if (typeof NetClient !== 'undefined') {
        NetClient.sendAttack(player.attackType, player.comboStep, player.yaw);
      }
    }

    function triggerEmote(name) {
      AudioFX.unlock();
      if (player.alive === false) return;
      if (player.emote === name && name !== 'flip') { player.emote = null; updateEmoteButtons(); return; }
      player.attackType = null; player.attackTimer = 0;
      player.swingVfxFired = false; player.sparkVfxFired = false;
      player.emote = name; player.emoteTimer = 0;
      if (name === 'flip') {
        if (player.grounded) { player.vel.y = 42; player.grounded = false; }
        AudioFX.flip();
      }
      if (typeof NetClient !== 'undefined' && NetClient.connected) {
        NetClient.send({ t: 'emote', name: player.emote || '' });
      }
      updateEmoteButtons();
    }
    let lastParryMs = 0;
    function triggerParry() {
      AudioFX.unlock();
      if (player.alive === false || !player.swordEquipped) return;
      const now = performance.now();
      if (now - lastParryMs < 720) return;
      lastParryMs = now;
      player.parryTimer = 0.4;
      if (typeof NetClient !== 'undefined' && NetClient.connected) {
        NetClient.send({ t: 'parry' });
      }
      if (typeof AudioFX !== 'undefined' && AudioFX.unsheath) AudioFX.unsheath();
      if (typeof showToast === 'function') showToast('Guard!');
    }
    function updateEmoteButtons() {
      document.getElementById('emoteWaveBtn').classList.toggle('active', player.emote === 'wave');
      document.getElementById('emoteDanceBtn').classList.toggle('active', player.emote === 'dance');
      document.getElementById('emoteFlipBtn').classList.toggle('active', player.emote === 'flip');
    }
    function updateSprintUI() {
      const on = Boolean(player.sprinting);
      const runHudBtn = document.getElementById('runBtn');
      const runTouchBtn = document.getElementById('tRun');
      if (runHudBtn) {
        runHudBtn.classList.toggle('active', on);
        runHudBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      if (runTouchBtn) {
        runTouchBtn.classList.toggle('active', on);
        runTouchBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }
    function toggleSprint(forceState) {
      const next = typeof forceState === 'boolean' ? forceState : !player.sprinting;
      if (player.sprinting === next) return;
      player.sprinting = next;
      updateSprintUI();
      showToast(player.sprinting ? 'Run ON' : 'Run OFF');
    }

    function updateShiftLockUI() {
      const on = Boolean(player.shiftLock);
      const btn = document.getElementById('shiftLockBtn');
      const ret = document.getElementById('shiftLockReticle');
      if (btn) btn.classList.toggle('active', on);
      if (ret) ret.classList.toggle('hidden', !on);
    }

    function toggleShiftLock(forceState) {
      const next = typeof forceState === 'boolean' ? forceState : !player.shiftLock;
      if (player.shiftLock === next) return;
      player.shiftLock = next;
      updateShiftLockUI();
      const cv = document.getElementById('gameCanvas');
      if (next) {
        if (cv && cv.requestPointerLock) {
          try {
            const p = cv.requestPointerLock();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch (_) {}
        }
        showToast('Shift Lock ON (V / Alt)');
      } else {
        if (document.pointerLockElement === cv && document.exitPointerLock) {
          try { document.exitPointerLock(); } catch (_) {}
        }
        showToast('Shift Lock OFF');
      }
    }


    // Fixed-timestep physics accumulator so WalkSpeed=16 stays mathematically identical at every FPS & look direction
    const FIXED_DT = 1 / 120;
    let accum = 0;
    let lastTime = 0, rafId = null;
    function loop(now) {
      rafId = requestAnimationFrame(loop);
      const dt = Math.min(0.25, Math.max(0.001, (now - lastTime) / 1000 || 0.016));
      lastTime = now;

      // Micro-hitstop freeze frame on lunges, clashes & parries for crisp impact weight
      if (window._hitstopUntil && now < window._hitstopUntil) {
        updateCamera(dt * 0.2);
        if (typeof PostFX !== 'undefined' && PostFX.ready && PostFX.enabled) PostFX.render(scene, camera);
        else renderer.render(scene, camera);
        return;
      }

      if (!window.inStartMenu) {
        accum += dt;
        while (accum >= FIXED_DT) {
          updatePlayer(FIXED_DT);
          accum -= FIXED_DT;
        }
      }
      updateArenaMechanisms(dt);
      if (typeof updateRagdolls === 'function') updateRagdolls(dt);
      if (typeof NetClient !== 'undefined') NetClient.update(dt);
      // Keep the directional shadow camera locked around the player so shadows stay crisp everywhere on Cleave
      if (sunRef) {
        const mapSz = (sunRef.shadow && sunRef.shadow.mapSize && sunRef.shadow.mapSize.x) ? sunRef.shadow.mapSize.x : 1024;
        const snap = 156 / mapSz;
        const shouldUpdateShadow = gfxQuality === 'high' || ((_shadowFrame + 1) % (gfxQuality === 'fast' ? 3 : 2) === 0);
        if (shouldUpdateShadow) {
          const sx = Math.round(player.pos.x / snap) * snap;
          const sy = Math.round(player.pos.y / snap) * snap;
          const sz = Math.round(player.pos.z / snap) * snap;
          if (sunRef.target.position.x !== sx || sunRef.target.position.y !== sy || sunRef.target.position.z !== sz) {
            sunRef.target.position.set(sx, sy, sz);
            sunRef.position.set(sx + SUN_OFFSET.x, sy + SUN_OFFSET.y, sz + SUN_OFFSET.z);
            sunRef.target.updateMatrixWorld();
          }
        }
      }
      updateCamera(dt);

      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i]; pt.life -= dt;
        if (pt.life <= 0) { scene.remove(pt.mesh); particles.splice(i, 1); continue; }
        pt.vel.y -= (pt.isSpark ? 18 : 28) * dt;
        pt.mesh.position.addScaledVector(pt.vel, dt);
        const k = Math.max(0.05, pt.life / pt.maxLife);
        if (pt.isSpark) pt.mesh.scale.set(k * 0.85, k * 0.85, k * 1.45);
        else pt.mesh.scale.setScalar(k);
      }
      for (let i = slashArcs.length - 1; i >= 0; i--) {
        const s = slashArcs[i]; s.life -= dt;
        const progress = 1 - Math.max(0, s.life / s.maxLife);
        if (s.life <= 0) {
          scene.remove(s.mesh);
          s.mesh.traverse(obj => {
            if (obj.geometry && !obj.userData.isSharedVfx) obj.geometry.dispose();
            if (obj.material) obj.material.dispose();
          });
          slashArcs.splice(i, 1);
          continue;
        }
        const fade = Math.pow(s.life / s.maxLife, 1.35);
        if (s.isGroup) {
          if (s.isLunge) {
            // Thrust streak shoots slightly forward and expands ring
            s.mesh.children.forEach((child, idx) => {
              if (idx === 0) { child.material.opacity = 0.90 * fade; child.scale.set(1 - progress * 0.35, 1 - progress * 0.35, 1 + progress * 0.35); }
              else if (idx === 1) { child.material.opacity = 0.52 * fade; child.scale.set(1 + progress * 0.28, 1 + progress * 0.28, 1 + progress * 0.2); }
              else if (idx === 2) { child.material.opacity = 0.85 * fade; child.scale.setScalar(1 + progress * 2.1); }
            });
          } else {
            // Slash smear sweeps slightly forward along swing direction as it fades
            s.mesh.rotation.y += s.spinDir * dt * 6.5;
            s.mesh.scale.setScalar(1 + progress * 0.16);
            s.mesh.children.forEach((child, idx) => {
              child.material.opacity = (idx === 0 ? 0.94 : 0.36) * fade;
            });
          }
        } else if (s.mesh.material) {
          s.mesh.material.opacity = 0.72 * fade;
          s.mesh.scale.setScalar(1 + progress * 0.22);
        }
      }

      if (typeof updateSceneCulling === 'function') updateSceneCulling();
      if (typeof updatePlanarReflections === 'function') updatePlanarReflections();
      if (gfxQuality !== 'high') {
        _shadowFrame++;
        const shadowStride = gfxQuality === 'fast' ? 3 : 2;
        if (_shadowFrame % shadowStride === 0) renderer.shadowMap.needsUpdate = true;
      }
      if (typeof PostFX !== 'undefined' && PostFX.ready && PostFX.enabled) {
        PostFX.render(scene, camera);
      } else {
        renderer.render(scene, camera);
      }
    }


    function bindEvents() {
      const canvas = document.getElementById('gameCanvas');
      function updateCameraProjection() {
        const w = window.innerWidth;
        const h = Math.max(1, window.innerHeight);
        const aspect = w / h;
        const maxHFovRad = THREE.MathUtils.degToRad(90);
        const hBoundedVFov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(maxHFovRad / 2) / Math.max(0.4, aspect)));
        const nextFov = aspect > 1.5
          ? Math.min(58, hBoundedVFov)
          : Math.min(68, Math.max(58, 58 + (1.2 - aspect) * 14));
        camera.fov = THREE.MathUtils.clamp(nextFov, 44, 68);
        camera.userData.baseFov = camera.fov;
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        if (typeof PostFX !== 'undefined' && PostFX.ready && PostFX.enabled) PostFX.resize(w, h);
      }
      window.addEventListener('resize', updateCameraProjection);
      window.addEventListener('orientationchange', () => {
        updateCameraProjection();
        setTimeout(updateCameraProjection, 140);
      });
      window.addEventListener('keydown', e => {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
        if (e.repeat) return;
        AudioFX.unlock();
        if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
        keys[e.code] = true;
        if (e.code === 'Space') player.jumpBuffer = 0.14;
        else if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !player.flying) toggleSprint();
        else if (e.code === 'KeyE') { triggerParry(); return; }
        if (e.code === 'KeyQ') toggleSwordEquip();
        else if (e.code === 'KeyV' || e.code === 'AltLeft') { e.preventDefault(); toggleShiftLock(); }
        else if (e.code === 'KeyF') triggerPlayerAttack();
        else if (e.code === 'KeyR') respawnPlayer(false);
        else if (e.code === 'Digit1') triggerEmote('wave');
        else if (e.code === 'Digit2') triggerEmote('dance');
        else if (e.code === 'Digit3') triggerEmote('flip');
        else if (e.code === 'KeyG' && NetClient && NetClient.user && NetClient.user.isAdmin) {
          player.flying = !player.flying;
          NetClient.send({ t: 'admin_cmd', cmd: 'fly', value: player.flying });
          updateAdminUI();
          showToast(player.flying ? 'Fly ON (Space up / Shift down)' : 'Fly OFF');
        }
        else if (e.code === 'Escape') {
          const accModal = document.getElementById('accountModal');
          if (accModal && !accModal.classList.contains('hidden')) accModal.classList.add('hidden');
        }
        else if (e.code === 'Enter') {
          const accModal = document.getElementById('accountModal');
          if (accModal && !accModal.classList.contains('hidden')) return;
          const cb = document.getElementById('chatBox');
          const ci = document.getElementById('chatInput');
          const lbP = document.getElementById('lbPanel');
          if (lbP) lbP.classList.add('hidden');
          if (cb && ci) {
            cb.classList.remove('hidden');
            ci.focus();
          }
        }
      });
      window.addEventListener('keyup', e => { keys[e.code] = false; });
      window.addEventListener('blur', () => {
        for (const k in keys) keys[k] = false;
        camState.dragging = false;
        activePointerId = null;
        if (typeof resetJoy === 'function') resetJoy();
      });

      // Left-click attacks; drag (right-click or >6px left drag) orbits camera (pointerId-isolated for multi-touch)
      let downX = 0, downY = 0, moved = false, btn = 0, activePointerId = null;
      const shiftLockBtn = document.getElementById('shiftLockBtn');
      if (shiftLockBtn) {
        shiftLockBtn.addEventListener('pointerdown', e => {
          e.preventDefault();
          e.stopPropagation();
          AudioFX.unlock();
          toggleShiftLock();
        });
      }
      document.addEventListener('pointerlockerror', () => {
        // Keep Shift Lock active with drag/touch fallback if pointer lock is blocked
      });
      document.addEventListener('mousemove', e => {
        const cv = document.getElementById('gameCanvas');
        if (document.pointerLockElement !== cv || !player.shiftLock) return;
        const dx = e.movementX || 0;
        const dy = e.movementY || 0;
        camState.yaw -= dx * 0.0042;
        const minPitch = player.flying ? -1.25 : 0.08;
        camState.pitch = THREE.MathUtils.clamp(camState.pitch + dy * 0.0038, minPitch, 1.34);
      });
      canvas.addEventListener('pointerdown', e => {
        AudioFX.unlock();
        const isTouch = e.pointerType === 'touch';
        if (!isTouch && player.shiftLock && document.pointerLockElement === canvas && e.button === 0) {
          triggerPlayerAttack();
          return;
        }
        if (!isTouch && player.shiftLock && canvas.requestPointerLock && document.pointerLockElement !== canvas) {
          try {
            const p = canvas.requestPointerLock();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch (_) {}
        }
        // Ignore pointers already owned by the joystick or touch buttons
        if (e.target !== canvas) return;
        if (activePointerId !== null) return;
        activePointerId = e.pointerId;
        downX = e.clientX; downY = e.clientY; moved = false; btn = e.button;
        camState.dragging = true; camState.lastX = e.clientX; camState.lastY = e.clientY;
        try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      });
      canvas.addEventListener('pointermove', e => {
        if (!camState.dragging || e.pointerId !== activePointerId) return;
        const dx = e.clientX - camState.lastX, dy = e.clientY - camState.lastY;
        if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) moved = true;
        camState.lastX = e.clientX; camState.lastY = e.clientY;
        camState.yaw -= dx * 0.007;
        const minPitch = player.flying ? -1.25 : 0.08;
        camState.pitch = THREE.MathUtils.clamp(camState.pitch + dy * 0.006, minPitch, 1.34);
      });
      const endDrag = (e) => {
        if (e.pointerId !== activePointerId) return;
        if (e.pointerType !== 'touch' && camState.dragging && !moved && btn === 0) triggerPlayerAttack();
        camState.dragging = false;
        activePointerId = null;
      };
      canvas.addEventListener('pointerup', endDrag);
      canvas.addEventListener('pointercancel', (e) => {
        if (e.pointerId !== activePointerId) return;
        camState.dragging = false;
        activePointerId = null;
      });
      canvas.addEventListener('contextmenu', e => e.preventDefault());
      let camPrefTimer = null;
      canvas.addEventListener('wheel', e => {
        e.preventDefault();
        camState.targetDist = THREE.MathUtils.clamp(camState.targetDist + e.deltaY * 0.016, 7, 36);
        clearTimeout(camPrefTimer);
        camPrefTimer = setTimeout(saveCurrentPrefs, 450);
      }, { passive: false });

      document.getElementById('attackBtn').addEventListener('click', () => toggleSwordEquip());
      const emBtn = document.getElementById('emoteMenuBtn');
      const emDrawer = document.getElementById('emoteDrawer');
      if (emBtn && emDrawer) emBtn.addEventListener('click', () => emDrawer.classList.toggle('hidden'));
      document.getElementById('emoteWaveBtn').addEventListener('click', () => triggerEmote('wave'));
      document.getElementById('emoteDanceBtn').addEventListener('click', () => triggerEmote('dance'));
      document.getElementById('emoteFlipBtn').addEventListener('click', () => triggerEmote('flip'));
      document.getElementById('respawnBtn').addEventListener('click', () => respawnPlayer(false));
      document.getElementById('soundBtn').addEventListener('click', () => {
        AudioFX.unlock(); AudioFX.setMuted(!AudioFX.muted);
        document.getElementById('soundOnIcon').classList.toggle('hidden', AudioFX.muted);
        document.getElementById('soundOffIcon').classList.toggle('hidden', !AudioFX.muted);
        saveCurrentPrefs();
      });
      // Auto-drop straight into the world (no legacy start menu overlay)
      enterGame();
      document.body.classList.remove('menu-open');
      if (startMenuEl) startMenuEl.style.display = 'none';
      // Hide legacy combat/sword HUD elements
      ['scoreHud', 'hpHud', 'killFeed', 'leaderboardBtn', 'accountBtn', 'tSlash', 'tParry'].forEach((_id) => {
        const _el = document.getElementById(_id);
        if (_el) _el.style.display = 'none';
      });

      // Roblox-style keybinds: I/O camera zoom, Esc notifies parent shell
      window.addEventListener('keydown', (e) => {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
        const k = e.key.toLowerCase();
        if (k === 'i' && typeof camState !== 'undefined') {
          camState.dist = Math.max(4, (camState.dist || 16) - 2);
        } else if (k === 'o' && typeof camState !== 'undefined') {
          camState.dist = Math.min(48, (camState.dist || 16) + 2);
        } else if (k === 'escape') {
          window.parent?.postMessage({ type: 'cleave:toggleMenu' }, '*');
        }
      });

      document.getElementById('helpBtn').addEventListener('click', () => {
        const ap = document.getElementById('adminPanel'); if (ap) ap.classList.add('hidden');
        document.getElementById('helpPanel').classList.toggle('hidden');
      });
      document.getElementById('closeHelpBtn').addEventListener('click', () => document.getElementById('helpPanel').classList.add('hidden'));
      document.getElementById('lookBtn').addEventListener('click', () => {
        lookIdx = (lookIdx + 1) % LOOKS.length;
        applyLook(lookIdx);
        if (typeof NetClient !== 'undefined') NetClient.saveSkin(currentSkin).catch(() => {});
      });
      document.getElementById('resetScoreBtn').addEventListener('click', () => {
        respawnPlayer(false);
        showToast('Position Reset');
      });

      // Analog Joystick (thumb-relative origin eliminates off-center left drift on horizontal/landscape view)
      const joyBase = document.getElementById('joystickBase'), joyKnob = document.getElementById('joystickKnob');
      let joyId = null, joyOriginX = 0, joyOriginY = 0;
      const MAX_R = 40, DZ = 0.16, SNAP_RAD = (7 * Math.PI) / 180;
      function updateJoy(cx, cy) {
        let dx = cx - joyOriginX;
        let dy = cy - joyOriginY;
        const dist = Math.hypot(dx, dy);
        if (dist > MAX_R) {
          dx = (dx / dist) * MAX_R;
          dy = (dy / dist) * MAX_R;
        }
        joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
        const norm = Math.min(1, dist / MAX_R);
        if (norm < DZ) {
          touch.joyX = 0;
          touch.joyY = 0;
          return;
        }
        const clampedDist = Math.hypot(dx, dy) || 1;
        let nx = dx / clampedDist;
        let ny = dy / clampedDist;
        // Subtle cardinal detent keeps straight forward/back/left/right rock-steady with no sideways drift
        const ang = Math.atan2(ny, nx);
        const nearestCard = Math.round(ang / (Math.PI / 2)) * (Math.PI / 2);
        if (Math.abs(ang - nearestCard) < SNAP_RAD) {
          nx = Math.cos(nearestCard);
          ny = Math.sin(nearestCard);
        }
        // Always output full unit direction so speed stays strictly constant regardless of thumb position
        touch.joyX = nx;
        touch.joyY = ny;
      }
      function resetJoy(e) {
        if (e && e.pointerId !== undefined && joyId !== null && e.pointerId !== joyId) return;
        joyId = null;
        joyBase.classList.remove('active');
        joyKnob.style.transform = 'translate(0,0)';
        touch.joyX = 0;
        touch.joyY = 0;
      }
      joyBase.addEventListener('pointerdown', e => {
        e.preventDefault();
        e.stopPropagation();
        AudioFX.unlock();
        if (joyId !== null) return;
        joyId = e.pointerId;
        joyOriginX = e.clientX;
        joyOriginY = e.clientY;
        try { joyBase.setPointerCapture(e.pointerId); } catch (_) {}
        joyBase.classList.add('active');
        joyKnob.style.transform = 'translate(0,0)';
        touch.joyX = 0;
        touch.joyY = 0;
      });
      joyBase.addEventListener('pointermove', e => {
        if (e.pointerId !== joyId) return;
        e.preventDefault();
        e.stopPropagation();
        updateJoy(e.clientX, e.clientY);
      });
      joyBase.addEventListener('pointerup', resetJoy);
      joyBase.addEventListener('pointercancel', resetJoy);
      joyBase.addEventListener('lostpointercapture', resetJoy);
      window.addEventListener('resize', () => resetJoy());
      window.addEventListener('orientationchange', () => resetJoy());
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          resetJoy();
          camState.dragging = false;
          activePointerId = null;
        }
      });

      const bindTouchAction = (el, onPress) => {
        if (!el) return;
        const held = new Set();
        el.addEventListener('pointerdown', e => {
          e.preventDefault();
          e.stopPropagation();
          held.add(e.pointerId);
          el.classList.add('pressed');
          onPress();
        });
        const release = (e) => {
          e.stopPropagation();
          if (e && e.pointerId !== undefined) held.delete(e.pointerId);
          else held.clear();
          if (held.size === 0) el.classList.remove('pressed');
        };
        ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => el.addEventListener(ev, release));
      };
      bindTouchAction(document.getElementById('tJump'), () => { AudioFX.unlock(); player.jumpBuffer = 0.14; });
      bindTouchAction(document.getElementById('tSlash'), () => { triggerPlayerAttack(); });
      const rb = document.getElementById('tRun');
      if (rb) rb.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); AudioFX.unlock(); toggleSprint(); });
      const runHudBtn = document.getElementById('runBtn');
      if (runHudBtn) runHudBtn.addEventListener('click', () => { AudioFX.unlock(); toggleSprint(); });
      updateSprintUI();



      // Fullscreen toggle (mobile landscape + desktop)
      const fsBtn = document.getElementById('fullscreenBtn');
      if (fsBtn) fsBtn.addEventListener('click', toggleFullscreen);
      const syncFsIcon = () => {
        const isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
        const enterI = document.getElementById('fsEnterIcon');
        const exitI = document.getElementById('fsExitIcon');
        if (enterI) enterI.classList.toggle('hidden', isFs);
        if (exitI) exitI.classList.toggle('hidden', !isFs);
      };
      document.addEventListener('fullscreenchange', syncFsIcon);
      document.addEventListener('webkitfullscreenchange', syncFsIcon);

      // Chat box & toggle
      const chatToggle = document.getElementById('chatToggleBtn');
      const chatBox = document.getElementById('chatBox');
      const chatForm = document.getElementById('chatForm');
      const chatInput = document.getElementById('chatInput');
      if (chatToggle && chatBox) {
        chatToggle.addEventListener('click', () => {
          const lbP = document.getElementById('lbPanel'); if (lbP) lbP.classList.add('hidden');
          chatBox.classList.toggle('hidden');
          if (!chatBox.classList.contains('hidden') && chatInput) chatInput.focus();
        });
      }
      if (chatForm && chatInput) {
        chatForm.addEventListener('submit', e => {
          e.preventDefault();
          const msg = chatInput.value.trim();
          if (msg) NetClient.sendChat(msg);
          chatInput.value = '';
          chatInput.blur();
        });
        chatInput.addEventListener('keydown', e => {
          if (e.code === 'Escape') {
            chatInput.blur();
            if (chatBox) chatBox.classList.add('hidden');
          }
        });
      }

      // Admin panel
      const adminBtn = document.getElementById('adminBtn');
      const adminPanel = document.getElementById('adminPanel');
      if (adminBtn && adminPanel) adminBtn.addEventListener('click', () => {
        const hp = document.getElementById('helpPanel'); if (hp) hp.classList.add('hidden');
        adminPanel.classList.toggle('hidden');
        updateAdminUI();
      });
      const flyBtn = document.getElementById('adminFlyBtn');
      if (flyBtn) flyBtn.addEventListener('click', () => {
        player.flying = !player.flying;
        NetClient.send({ t: 'admin_cmd', cmd: 'fly', value: player.flying });
        updateAdminUI();
        showToast(player.flying ? 'Fly ON (WASD aim · Space/Shift)' : 'Fly OFF');
      });
      const godBtn = document.getElementById('adminGodBtn');
      if (godBtn) godBtn.addEventListener('click', () => {
        player.godMode = !player.godMode;
        NetClient.send({ t: 'admin_cmd', cmd: 'god', value: player.godMode });
        updateAdminUI();
        showToast(player.godMode ? 'God Mode ON' : 'God Mode OFF');
      });
      const invisBtn = document.getElementById('adminInvisBtn');
      if (invisBtn) invisBtn.addEventListener('click', () => {
        player.invisible = !player.invisible;
        NetClient.send({ t: 'admin_cmd', cmd: 'invis', value: player.invisible });
        updateAdminUI();
        showToast(player.invisible ? 'Invisible ON' : 'Invisible OFF');
      });
      const healBtn = document.getElementById('adminHealBtn');
      if (healBtn) healBtn.addEventListener('click', () => {
        player.hp = player.maxHp;
        updateHpHud();
        NetClient.send({ t: 'admin_cmd', cmd: 'heal' });
        showToast('Healed to 100 HP');
      });
      document.querySelectorAll('[data-admin-speed]').forEach(b => {
        b.addEventListener('click', () => {
          const spd = Number(b.getAttribute('data-admin-speed')) || 16;
          player.walkSpeed = spd;
          NetClient.send({ t: 'admin_cmd', cmd: 'speed', value: spd });
          updateAdminUI();
          showToast('WalkSpeed: ' + spd);
        });
      });
      document.querySelectorAll('[data-admin-flyspeed]').forEach(b => {
        b.addEventListener('click', () => {
          const spd = Number(b.getAttribute('data-admin-flyspeed')) || 56;
          player.flySpeed = spd;
          NetClient.send({ t: 'admin_cmd', cmd: 'flySpeed', value: spd });
          updateAdminUI();
          showToast('FlySpeed: ' + spd);
        });
      });
      document.querySelectorAll('[data-admin-jp]').forEach(b => {
        b.addEventListener('click', () => {
          const jp = Number(b.getAttribute('data-admin-jp')) || 50;
          player.jumpPower = jp;
          NetClient.send({ t: 'admin_cmd', cmd: 'jumpPower', value: jp });
          updateAdminUI();
          showToast('JumpPower: ' + jp);
        });
      });

      const getAdminTarget = () => {
        const sel = document.getElementById('adminTargetSelect');
        const id = sel ? sel.value : '';
        if (!id) { showToast('Pick a target player'); return null; }
        return id;
      };
      const bindTargetBtn = (elId, cmd) => {
        const el = document.getElementById(elId);
        if (!el) return;
        el.addEventListener('click', () => {
          const targetId = getAdminTarget();
          if (!targetId) return;
          NetClient.send({ t: 'admin_cmd', cmd, targetId });
        });
      };
      bindTargetBtn('adminTpBtn', 'tp');
      bindTargetBtn('adminBringBtn', 'bring');
      bindTargetBtn('adminFreezeBtn', 'freeze');
      bindTargetBtn('adminSmiteBtn', 'smite');
      bindTargetBtn('adminKillBtn', 'kill');
      bindTargetBtn('adminKickBtn', 'kick');

      const healAllBtn = document.getElementById('adminHealAllBtn');
      if (healAllBtn) healAllBtn.addEventListener('click', () => NetClient.send({ t: 'admin_cmd', cmd: 'healAll' }));
      const bringAllBtn = document.getElementById('adminBringAllBtn');
      if (bringAllBtn) bringAllBtn.addEventListener('click', () => NetClient.send({ t: 'admin_cmd', cmd: 'bringAll' }));

      const annForm = document.getElementById('adminAnnounceForm');
      const annInput = document.getElementById('adminAnnounceInput');
      if (annForm && annInput) {
        annForm.addEventListener('submit', e => {
          e.preventDefault();
          const text = annInput.value.trim();
          if (text) NetClient.send({ t: 'admin_cmd', cmd: 'announce', text });
          annInput.value = '';
          annInput.blur();
        });
      }

      // Leaderboard tabs
      const tabAll = document.getElementById('lbTabAll');
      const tabLive = document.getElementById('lbTabLive');
      if (tabAll) tabAll.addEventListener('click', () => {
        lbMode = 'alltime';
        if (typeof NetClient !== 'undefined') NetClient.fetchGlobalLeaderboard();
        updateLeaderboardUI();
      });
      if (tabLive) tabLive.addEventListener('click', () => {
        lbMode = 'live';
        updateLeaderboardUI();
      });

      // Account & Skin Studio Modal
      const accModal = document.getElementById('accountModal');
      const accBtn = document.getElementById('accountBtn');
      const closeAccBtn = document.getElementById('closeAccountBtn');
      const tabAcc = document.getElementById('tabAccount');
      const tabSkin = document.getElementById('tabSkin');
      const paneAcc = document.getElementById('paneAccount');
      const paneSkin = document.getElementById('paneSkin');
      const authErr = document.getElementById('authError');

      const showAuthMsg = (msg, ok = false) => {
        if (!authErr) return;
        authErr.textContent = msg || '';
        authErr.className = 'text-[11px] min-h-[16px] ' + (ok ? 'text-[#22c55e]' : 'text-[#ef4444]');
      };
      const switchModalTab = (which) => {
        const isSkin = which === 'skin';
        if (tabAcc) tabAcc.classList.toggle('active', !isSkin);
        if (tabSkin) tabSkin.classList.toggle('active', isSkin);
        if (paneAcc) paneAcc.classList.toggle('hidden', isSkin);
        if (paneSkin) paneSkin.classList.toggle('hidden', !isSkin);
        if (isSkin) syncSkinPickers();
      };
      if (accBtn && accModal) accBtn.addEventListener('click', () => {
        const hp = document.getElementById('helpPanel'); if (hp) hp.classList.add('hidden');
        accModal.classList.toggle('hidden');
        updateAccountUI();
        syncSkinPickers();
        showAuthMsg('');
      });
      if (closeAccBtn && accModal) closeAccBtn.addEventListener('click', () => accModal.classList.add('hidden'));
      if (tabAcc) tabAcc.addEventListener('click', () => switchModalTab('account'));
      if (tabSkin) tabSkin.addEventListener('click', () => switchModalTab('skin'));

      const doAuth = async (mode) => {
        const uEl = document.getElementById('authUsername');
        const pEl = document.getElementById('authPassword');
        const username = uEl ? uEl.value.trim() : '';
        const password = pEl ? pEl.value : '';
        showAuthMsg('');
        try {
          if (mode === 'register') {
            await NetClient.register(username, password);
            showAuthMsg('Account created & signed in!', true);
            showToast('Welcome, ' + username + '!');
          } else {
            await NetClient.login(username, password);
            showAuthMsg('Signed in!', true);
            showToast('Welcome back, ' + username + '!');
          }
          if (pEl) pEl.value = '';
        } catch (err) {
          showAuthMsg(err.message || 'Authentication failed.');
        }
      };
      const loginBtn = document.getElementById('authLoginBtn');
      const regBtn = document.getElementById('authRegisterBtn');
      const outBtn = document.getElementById('authLogoutBtn');
      if (loginBtn) loginBtn.addEventListener('click', () => doAuth('login'));
      if (regBtn) regBtn.addEventListener('click', () => doAuth('register'));
      if (outBtn) outBtn.addEventListener('click', async () => {
        await NetClient.logout();
        showToast('Signed out');
      });

      // Live R6 part color pickers
      ['head','torso','leftArm','rightArm','leftLeg','rightLeg'].forEach(part => {
        const picker = document.getElementById('skin_' + part);
        if (!picker) return;
        picker.addEventListener('input', () => {
          currentSkin[part] = picker.value.toLowerCase();
          applyCustomSkin(currentSkin, true);
        });
      });

      // Preset buttons inside Skin Studio
      document.querySelectorAll('[data-skin-preset]').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = parseInt(btn.getAttribute('data-skin-preset'), 10);
          if (!isNaN(idx) && LOOKS[idx]) applyLook(idx);
        });
      });

      // Face expression, hat & back accessory pickers inside Skin Studio
      const buildPickerButtons = (hostId, list, attr, field) => {
        const host = document.getElementById(hostId);
        if (!host || !Array.isArray(list)) return;
        host.innerHTML = '';
        list.forEach(item => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'hud-btn !min-h-[26px] !px-1 !text-[10px]';
          b.setAttribute(attr, item.id);
          const req = (field === 'weapon' && item.unlock) ? item.unlock : null;
          const u = (typeof NetClient !== 'undefined' && NetClient.user) ? NetClient.user : null;
          const myKos = u ? (u.kos || 0) : 0;
          const myBest = u ? (u.bestStreak || 0) : 0;
          const isAdminUser = Boolean(u && u.isAdmin);
          const alreadyEq = currentSkin.weapon === item.id;
          const unlocked = !req || isAdminUser || alreadyEq || (req.kos && myKos >= req.kos) || (req.streak && myBest >= req.streak);
          b.textContent = unlocked ? item.label : `${item.label} (${req.label})`;
          b.classList.toggle('skin-locked', !unlocked);
          b.addEventListener('click', () => {
            if (!unlocked) {
              if (typeof showToast === 'function') showToast(`Unlock ${item.label}: ${req.label}`);
              return;
            }
            currentSkin[field] = item.id;
            applyCustomSkin(currentSkin, true);
          });
          host.appendChild(b);
        });
      };
      if (typeof FACE_EXPRESSIONS !== 'undefined') buildPickerButtons('facePicker', FACE_EXPRESSIONS, 'data-face-id', 'face');
      if (typeof HAT_ACCESSORIES !== 'undefined') buildPickerButtons('hatPicker', HAT_ACCESSORIES, 'data-hat-id', 'hat');
      if (typeof BACK_ACCESSORIES !== 'undefined') buildPickerButtons('backPicker', BACK_ACCESSORIES, 'data-back-id', 'back');
      if (typeof WEAPON_SKINS !== 'undefined') buildPickerButtons('weaponPicker', WEAPON_SKINS, 'data-weapon-id', 'weapon');
      syncSkinPickers();

      const saveSkinBtn = document.getElementById('saveSkinBtn');
      const skinStatus = document.getElementById('skinStatus');
      if (saveSkinBtn) saveSkinBtn.addEventListener('click', async () => {
        try {
          const savedRemote = await NetClient.saveSkin(currentSkin);
          if (skinStatus) {
            skinStatus.textContent = savedRemote ? 'Saved to your account!' : 'Saved locally (sign in to sync forever).';
            skinStatus.className = 'text-[11px] text-[#22c55e] text-center min-h-[16px]';
          }
          showToast(savedRemote ? 'Skin saved!' : 'Skin updated');
        } catch (err) {
          if (skinStatus) {
            skinStatus.textContent = err.message || 'Could not save skin.';
            skinStatus.className = 'text-[11px] text-[#ef4444] text-center min-h-[16px]';
          }
        }
      });

      // Leaderboard toggle
      const lbBtn = document.getElementById('lbBtn');
      const lbPanel = document.getElementById('lbPanel');
      if (lbBtn && lbPanel) {
        lbBtn.addEventListener('click', () => {
          const cb = document.getElementById('chatBox'); if (cb) cb.classList.add('hidden');
          lbPanel.classList.toggle('hidden');
          updateLeaderboardUI();
        });
      }

      // Server URL settings
      const srvInput = document.getElementById('serverUrlInput');
      const srvConnectBtn = document.getElementById('serverConnectBtn');
      if (srvInput) {
        try { srvInput.value = localStorage.getItem('cleave_server_url') || NetClient.resolveServerUrl(); } catch (_) {}
      }
      if (srvConnectBtn && srvInput) {
        srvConnectBtn.addEventListener('click', () => {
          const val = srvInput.value.trim();
          try {
            if (val) localStorage.setItem('cleave_server_url', NetClient.normalizeWsUrl(val));
            else localStorage.removeItem('cleave_server_url');
          } catch (_) {}
          if (val) NetClient.connect(val);
          else NetClient.disconnect();
        });
      }

      const jt = document.getElementById('joyToggleBtn'), tw = document.getElementById('touchControls');
      jt.addEventListener('click', () => {
        touch.forceShow = !touch.forceShow;
        tw.classList.toggle('force-show', touch.forceShow);
        jt.textContent = touch.forceShow ? 'On' : 'Auto';
        jt.classList.toggle('active', touch.forceShow);
        saveCurrentPrefs();
      });

      const ajb = document.getElementById('autoJumpBtn');
      const modes = ['auto', 'on', 'off'];
      const labels = { auto: 'Auto', on: 'On', off: 'Off' };
      ajb.addEventListener('click', () => {
        const idx = (modes.indexOf(player.autoJumpMode) + 1) % modes.length;
        player.autoJumpMode = modes[idx];
        ajb.textContent = labels[player.autoJumpMode];
        ajb.classList.toggle('active', player.autoJumpMode === 'on');
        showToast('AutoJump: ' + labels[player.autoJumpMode]);
        saveCurrentPrefs();
      });
      const gqb = document.getElementById('gfxQualityBtn');
      if (gqb) {
        gqb.addEventListener('click', () => {
          const modes = ['fast', 'balanced', 'high'];
          const next = modes[(modes.indexOf(gfxQuality) + 1) % modes.length];
          applyGraphicsQuality(next, false);
          saveCurrentPrefs();
        });
      }

      // Touch button scale & opacity presets
      const tcEl = document.getElementById('touchControls');
      const tsBtn = document.getElementById('touchSizeBtn');
      const toBtn = document.getElementById('touchOpacityBtn');
      const sizeModes = ['s', 'm', 'l'];
      const opModes = [100, 70, 45];
      let curTouchSize = 'm';
      let curTouchOp = 100;
      const syncTouchStyle = () => {
        if (tcEl) {
          tcEl.classList.toggle('touch-size-s', curTouchSize === 's');
          tcEl.classList.toggle('touch-size-l', curTouchSize === 'l');
          tcEl.classList.toggle('touch-op-70', curTouchOp === 70);
          tcEl.classList.toggle('touch-op-45', curTouchOp === 45);
        }
        if (tsBtn) tsBtn.textContent = curTouchSize.toUpperCase();
        if (toBtn) toBtn.textContent = curTouchOp + '%';
      };
      try {
        const lp = JSON.parse(localStorage.getItem('cleave_prefs') || 'null');
        if (lp && sizeModes.includes(lp.touchSize)) curTouchSize = lp.touchSize;
        if (lp && opModes.includes(lp.touchOp)) curTouchOp = lp.touchOp;
      } catch (_) {}
      syncTouchStyle();
      if (tsBtn) tsBtn.addEventListener('click', () => {
        curTouchSize = sizeModes[(sizeModes.indexOf(curTouchSize) + 1) % sizeModes.length];
        syncTouchStyle();
        try {
          const lp = JSON.parse(localStorage.getItem('cleave_prefs') || '{}') || {};
          lp.touchSize = curTouchSize;
          localStorage.setItem('cleave_prefs', JSON.stringify(lp));
        } catch (_) {}
      });
      if (toBtn) toBtn.addEventListener('click', () => {
        curTouchOp = opModes[(opModes.indexOf(curTouchOp) + 1) % opModes.length];
        syncTouchStyle();
        try {
          const lp = JSON.parse(localStorage.getItem('cleave_prefs') || '{}') || {};
          lp.touchOp = curTouchOp;
          localStorage.setItem('cleave_prefs', JSON.stringify(lp));
        } catch (_) {}
      });

      // Touch Parry button
      const tParryBtn = document.getElementById('tParry');
      if (tParryBtn) {
        bindTouchAction(tParryBtn, () => { triggerParry(); });
      }

      // Private Room Code & Invite Link controls
      const roomIn = document.getElementById('roomCodeInput');
      const roomGo = document.getElementById('roomJoinBtn');
      const roomCopy = document.getElementById('roomCopyBtn');
      if (roomIn && typeof NetClient !== 'undefined') roomIn.value = NetClient.getRoomCode();
      if (roomGo && roomIn && typeof NetClient !== 'undefined') {
        roomGo.addEventListener('click', () => {
          const code = NetClient.setRoomCode(roomIn.value);
          roomIn.value = code;
        });
      }
      if (roomCopy && typeof NetClient !== 'undefined') {
        roomCopy.addEventListener('click', async () => {
          const link = NetClient.getInviteLink();
          try {
            await navigator.clipboard.writeText(link);
            showToast('Invite link copied!');
          } catch (_) {
            showToast(link);
          }
        });
      }
    }


    function _setLoading(pct, text) {
      const bar = document.getElementById('loadingBar');
      const pctEl = document.getElementById('loadingPct');
      const stEl = document.getElementById('loadingStatus');
      const v = Math.max(0, Math.min(100, Math.round(pct)));
      if (bar) bar.style.width = v + '%';
      if (pctEl) pctEl.textContent = v + '%';
      if (stEl && text) stEl.textContent = text;
    }

    function _yieldFrame() {
      return new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
    }

    async function init() {
      const canvas = document.getElementById('gameCanvas');
      const _isCoarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      renderer = new THREE.WebGLRenderer({ canvas, antialias: !_isCoarse, powerPreference: 'high-performance' });
      renderer.setPixelRatio(window.devicePixelRatio || 1); // 100% native resolution
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.04;

      scene = new THREE.Scene();
      scene.background = new THREE.Color(0xcf5d24);
      scene.fog = new THREE.FogExp2(0xdc8848, 0.00145);
      camera = new THREE.PerspectiveCamera(58, window.innerWidth/window.innerHeight, 0.1, 700);
      camera.position.set(0, 8, -32);
      {
        const aspect = window.innerWidth / Math.max(1, window.innerHeight);
        const maxHFovRad = THREE.MathUtils.degToRad(90);
        const hBoundedVFov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(maxHFovRad / 2) / Math.max(0.4, aspect)));
        camera.fov = THREE.MathUtils.clamp(
          aspect > 1.5 ? Math.min(58, hBoundedVFov) : Math.min(68, Math.max(58, 58 + (1.2 - aspect) * 14)),
          44, 68
        );
        camera.userData.baseFov = camera.fov;
        camera.updateProjectionMatrix();
      }

      _setLoading(12, 'Building character & weapons...');
      await _yieldFrame();
      initR6Assets();
      initSwordAsset();

      _setLoading(26, 'Loading game configs & map...');
      await _yieldFrame();
      let mapData = null;
      const _qs = new URLSearchParams(window.location.search);
      const _gameId = _qs.get('gameId');
      const _baseplateFallback = {
        id: 'baseplate',
        name: 'Baseplate',
        palette: {},
        blocks: [
          { cx: 0, cy: -1, cz: 0, w: 256, h: 2, d: 256, hex: '#6b7280', isDeck: true },
          { cx: 0, cy: 0.5, cz: 0, w: 6, h: 1, d: 6, hex: '#9ca3af' }
        ],
        ladders: [], braziers: [], banners: [], pickups: [], shafts: []
      };
      if (_gameId) {
        try {
          const _res = await fetch('/api/games/' + encodeURIComponent(_gameId));
          if (_res.ok) {
            const _data = await _res.json();
            const _objs = _data && _data.version && _data.version.sceneData && Array.isArray(_data.version.sceneData.objects)
              ? _data.version.sceneData.objects
              : [];
            if (_objs.length > 0) {
              mapData = {
                id: _gameId,
                name: (_data.game && _data.game.title) || 'World',
                palette: {},
                blocks: _objs
                  .filter(o => o && (o.type === 'part' || o.type === 'spawn'))
                  .map(o => ({
                    cx: (o.position && o.position[0]) || 0,
                    cy: (o.position && o.position[1]) || 0,
                    cz: (o.position && o.position[2]) || 0,
                    w: (o.scale && o.scale[0]) || 4,
                    h: (o.scale && o.scale[1]) || 1,
                    d: (o.scale && o.scale[2]) || 4,
                    hex: (o.props && o.props.color) || (o.type === 'spawn' ? '#9ca3af' : '#6b7280'),
                    isDeck: Boolean(o.props && (o.props.isBaseplate === true || o.props.texture === 'grid'))
                  })),
                ladders: [], braziers: [], banners: [], pickups: [], shafts: []
              };
            }
          }
        } catch (_err) {}
      }
      if (!mapData) mapData = _baseplateFallback;

      _setLoading(36, 'Constructing arena geometry...');
      await _yieldFrame();
      buildArenaMap(mapData);

      _setLoading(52, 'Preparing renderer & quality...');
      await _yieldFrame();
      if (typeof PostFX !== 'undefined') PostFX.init(renderer, window.innerWidth, window.innerHeight);
      applyGraphicsQuality(_isCoarse ? 'fast' : 'high', true);

      _setLoading(66, 'Assembling player rig...');
      await _yieldFrame();
      playerRig = createR6RigInstance(LOOKS[lookIdx]);
      scene.add(playerRig.root);
      applyCustomSkin(currentSkin, false);
      bindEvents();
      updateHpHud();
      updateScoreHud();
      try { const lp = JSON.parse(localStorage.getItem('cleave_prefs') || 'null'); if (lp) applySavedPrefs(lp); } catch (_) {}
      updateAccountUI();
      updateAdminUI();
      updateLeaderboardUI();
      if (typeof NetClient !== 'undefined') NetClient.connect();

      // Start Menu controls
      const startMenuEl = document.getElementById('startMenu');
      const startPlayBtn = document.getElementById('startPlayBtn');
      const startSkinBtn = document.getElementById('startSkinBtn');
      const startSoundBtn = document.getElementById('startSoundBtn');
      const syncStartSoundLabel = () => {
        const sState = document.getElementById('startSoundState');
        if (sState) sState.textContent = (typeof AudioFX !== 'undefined' && AudioFX.muted) ? 'Off' : 'On';
      };
      const enterGame = () => {
        if (!window.inStartMenu) return;
        window.inStartMenu = false;
        document.body.classList.remove('menu-open');
        if (startMenuEl) startMenuEl.classList.add('dismissed');
        if (typeof AudioFX !== 'undefined' && AudioFX.unlock) AudioFX.unlock();
        if (typeof MusicEngine !== 'undefined') { MusicEngine.start(); MusicEngine.syncVolume(); }
        if (typeof AudioFX !== 'undefined' && AudioFX.playClick) AudioFX.playClick();
      };
      if (startPlayBtn) startPlayBtn.addEventListener('click', enterGame);
      if (startSkinBtn) startSkinBtn.addEventListener('click', () => {
        const am = document.getElementById('accountModal');
        if (am) {
          am.classList.remove('hidden');
          updateAccountUI();
          syncSkinPickers();
        }
      });
      if (startSoundBtn) startSoundBtn.addEventListener('click', () => {
        if (typeof AudioFX !== 'undefined') AudioFX.setMuted(!AudioFX.muted);
        syncStartSoundLabel();
        saveCurrentPrefs();
      });
      syncStartSoundLabel();
      window.addEventListener('keydown', (e) => {
        if (!window.inStartMenu) return;
        const tag = (e.target && e.target.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        const am = document.getElementById('accountModal');
        if (am && !am.classList.contains('hidden')) return;
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          enterGame();
        }
      });

      // Optimization: pause RAF loop when browser tab is hidden to save CPU/GPU/battery
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
        } else if (!rafId) {
          lastTime = performance.now();
          rafId = requestAnimationFrame(loop);
        }
      });

      // Optimization: graceful WebGL context loss handling
      canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
        if (typeof showToast === 'function') showToast('Graphics paused (context lost)');
      });
      canvas.addEventListener('webglcontextrestored', () => {
        if (typeof PostFX !== 'undefined') PostFX.resize(window.innerWidth, window.innerHeight);
        if (!rafId) {
          lastTime = performance.now();
          rafId = requestAnimationFrame(loop);
        }
      });

      // Precompile all shaders up front so the first camera turn never freezes
      _setLoading(80, 'Compiling WebGL shaders...');
      await _yieldFrame();
      if (renderer && renderer.compile) {
        try { renderer.compile(scene, camera); } catch (_) {}
      }

      // Warm up initial frames under the loading screen so textures upload & pipelines settle
      _setLoading(92, 'Warming up arena frames...');
      await _yieldFrame();
      try {
        updateCamera(0.016);
        if (typeof updateSceneCulling === 'function') updateSceneCulling();
        renderer.shadowMap.needsUpdate = true;
        if (typeof PostFX !== 'undefined' && PostFX.ready && PostFX.enabled) {
          PostFX.render(scene, camera);
        } else {
          renderer.render(scene, camera);
        }
        await _yieldFrame();
        if (typeof updatePlanarReflections === 'function') updatePlanarReflections();
        if (typeof PostFX !== 'undefined' && PostFX.ready && PostFX.enabled) {
          PostFX.render(scene, camera);
        } else {
          renderer.render(scene, camera);
        }
      } catch (_) {}

      _setLoading(100, 'Ready');
      await new Promise(r => setTimeout(r, 180));

      // Start render loop beneath the curtain, then fade out loading screen & reveal Start Menu
      if (rafId) cancelAnimationFrame(rafId);
      lastTime = performance.now();
      rafId = requestAnimationFrame(loop);

      const loadEl = document.getElementById('loadingOverlay');
      if (loadEl) {
        loadEl.classList.add('ready');
        setTimeout(() => { loadEl.style.display = 'none'; }, 360);
      }
      const smEl = document.getElementById('startMenu');
      if (smEl) smEl.classList.remove('loading-hidden');
    }

    window.addEventListener('load', init);
