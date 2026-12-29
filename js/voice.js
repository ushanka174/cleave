// WebRTC P2P Proximity Voice Chat signaled over existing WebSocket
// - Fetches optional TURN/ICE config from /api/voice-config (falls back to public STUN)
// - Routes remote streams through Web Audio GainNode (+ StereoPannerNode) so proximity
//   volume works reliably on iOS Safari and mobile browsers where <audio>.volume is read-only
// - Supports ICE restart recovery, offer glare resolution, and autoplay unlock retry
(function () {
  'use strict';

  const DEFAULT_ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ];

  const MAX_FULL_DIST = 18;
  const MAX_HEAR_DIST = 115;
  const SPEAKING_THRESHOLD = 14;
  const ICE_RESTART_DELAY_MS = 1800;

  window.VoiceChat = {
    enabled: false,
    _joining: false,
    stream: null,
    peers: new Map(), // remoteId -> { pc, audio, source, gain, panner, pendingIce, restartTimer, restarted }
    audioCtx: null,
    analyser: null,
    analyserBuf: null,
    selfSpeaking: false,
    _meterTimer: null,
    _iceConfig: null,
    _inited: false,

    init() {
      if (this._inited) return;
      this._inited = true;
      const btn = document.getElementById('voiceBtn');
      if (btn) {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.toggle();
        });
      }
      // Keep AudioContext and remote sinks unlocked on user interaction (mobile/Safari autoplay policy)
      const unlock = () => {
        if (this.audioCtx && this.audioCtx.state === 'suspended') {
          this.audioCtx.resume().catch(() => {});
        }
        for (const entry of this.peers.values()) {
          if (entry.audio && entry.audio.srcObject && entry.audio.paused) {
            const p = entry.audio.play();
            if (p && p.catch) p.catch(() => {});
          }
        }
      };
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('keydown', unlock, { passive: true });
      this._syncUI();
    },

    _syncUI() {
      const btn = document.getElementById('voiceBtn');
      const onIcon = document.getElementById('voiceOnIcon');
      const offIcon = document.getElementById('voiceOffIcon');
      if (onIcon) onIcon.classList.toggle('hidden', !this.enabled);
      if (offIcon) offIcon.classList.toggle('hidden', this.enabled);
      if (btn) {
        btn.classList.toggle('vc-active', this.enabled);
        btn.classList.toggle('vc-speaking', this.enabled && this.selfSpeaking);
        btn.title = this.enabled ? 'Voice Chat On (tap to mute/leave)' : 'Join Voice Chat (mic)';
      }
    },

    _ensureAudioCtx() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!this.audioCtx || this.audioCtx.state === 'closed') {
        this.audioCtx = new AC();
      }
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      return this.audioCtx;
    },

    async _getIceConfig() {
      if (this._iceConfig) return this._iceConfig;
      let iceServers = DEFAULT_ICE_SERVERS.slice();
      if (Array.isArray(window.CLEAVE_ICE_SERVERS) && window.CLEAVE_ICE_SERVERS.length > 0) {
        iceServers = window.CLEAVE_ICE_SERVERS;
      } else if (typeof NetClient !== 'undefined' && typeof NetClient.apiFetch === 'function') {
        try {
          const data = await NetClient.apiFetch('/api/voice-config', { method: 'GET' });
          if (data && Array.isArray(data.iceServers) && data.iceServers.length > 0) {
            iceServers = data.iceServers;
          }
        } catch (err) {
          console.warn('[VoiceChat] Using default STUN servers:', err && err.message ? err.message : err);
        }
      }
      this._iceConfig = { iceServers, iceCandidatePoolSize: 4 };
      return this._iceConfig;
    },

    async toggle() {
      if (this._joining) return;
      if (this.enabled) {
        this.leave(true);
      } else {
        await this.join();
      }
    },

    async join() {
      if (this.enabled || this._joining) return;
      if (typeof NetClient === 'undefined' || !NetClient.connected) {
        if (typeof showToast === 'function') showToast('Connect online to use Voice Chat');
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (typeof showToast === 'function') showToast('Mic requires HTTPS or supported browser');
        return;
      }
      if (typeof RTCPeerConnection === 'undefined') {
        if (typeof showToast === 'function') showToast('WebRTC Voice Chat unavailable here');
        return;
      }

      this._joining = true;
      // Create & resume AudioContext synchronously inside user gesture before any awaits
      this._ensureAudioCtx();

      try {
        const [stream] = await Promise.all([
          navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true
            },
            video: false
          }),
          this._getIceConfig()
        ]);
        this.stream = stream;
      } catch (err) {
        this._joining = false;
        const msg = err && err.name === 'NotAllowedError'
          ? 'Microphone permission denied'
          : 'Could not access microphone';
        console.warn('[VoiceChat] getUserMedia failed:', err);
        if (typeof showToast === 'function') showToast(msg);
        return;
      }

      // Guard if disconnected while permission prompt was open
      if (typeof NetClient === 'undefined' || !NetClient.connected) {
        this.stream.getTracks().forEach(t => { try { t.stop(); } catch (_) {} });
        this.stream = null;
        this._joining = false;
        return;
      }

      this.enabled = true;
      this._joining = false;
      this._startLocalMeter();
      this._syncUI();
      NetClient.send({ t: 'vc_join' });
      if (typeof showToast === 'function') showToast('Voice Chat ON (proximity)');
    },

    leave(notifyServer = true) {
      this._joining = false;
      if (!this.enabled && !this.stream && this.peers.size === 0) return;
      this.enabled = false;
      this.selfSpeaking = false;

      if (this._meterTimer) {
        clearInterval(this._meterTimer);
        this._meterTimer = null;
      }
      if (this.analyser) {
        try { this.analyser.disconnect(); } catch (_) {}
        this.analyser = null;
        this.analyserBuf = null;
      }
      for (const id of Array.from(this.peers.keys())) {
        this._closePeer(id);
      }
      if (this.stream) {
        this.stream.getTracks().forEach(t => { try { t.stop(); } catch (_) {} });
        this.stream = null;
      }
      if (this.audioCtx) {
        try { this.audioCtx.close(); } catch (_) {}
        this.audioCtx = null;
      }
      if (notifyServer && typeof NetClient !== 'undefined' && NetClient.connected) {
        NetClient.send({ t: 'vc_leave' });
        if (typeof showToast === 'function') showToast('Voice Chat OFF');
      }
      this._syncUI();
    },

    onDisconnect() {
      if (this.enabled || this._joining || this.stream || this.peers.size > 0) {
        this.leave(false);
      }
    },

    _startLocalMeter() {
      if (!this.stream) return;
      try {
        const ctx = this._ensureAudioCtx();
        if (!ctx) return;
        const src = ctx.createMediaStreamSource(this.stream);
        this.analyser = ctx.createAnalyser();
        this.analyser.fftSize = 256;
        src.connect(this.analyser);
        this.analyserBuf = new Uint8Array(this.analyser.frequencyBinCount);
        this._meterTimer = setInterval(() => {
          if (!this.analyser || !this.analyserBuf) return;
          if (this.audioCtx && this.audioCtx.state === 'suspended') {
            this.audioCtx.resume().catch(() => {});
          }
          this.analyser.getByteFrequencyData(this.analyserBuf);
          let sum = 0;
          for (let i = 0; i < this.analyserBuf.length; i++) sum += this.analyserBuf[i];
          const avg = sum / this.analyserBuf.length;
          const speaking = avg > SPEAKING_THRESHOLD;
          if (speaking !== this.selfSpeaking) {
            this.selfSpeaking = speaking;
            this._syncUI();
            if (typeof NetClient !== 'undefined' && NetClient.connected) {
              NetClient.send({ t: 'vc_speaking', speaking });
            }
          }
        }, 90);
      } catch (err) {
        console.warn('[VoiceChat] Local meter failed:', err);
      }
    },

    _attachRemoteStream(entry, remoteStream) {
      if (!entry || !remoteStream) return;

      // Always keep a muted <audio> sink attached so Chromium pulls WebRTC audio packets
      entry.audio.srcObject = remoteStream;
      const playPromise = entry.audio.play();
      if (playPromise && playPromise.catch) {
        playPromise.catch(() => {});
      }

      const ctx = this._ensureAudioCtx();
      if (ctx) {
        try {
          if (entry.source) { try { entry.source.disconnect(); } catch (_) {} }
          if (entry.gain) { try { entry.gain.disconnect(); } catch (_) {} }
          if (entry.panner) { try { entry.panner.disconnect(); } catch (_) {} }

          entry.audio.muted = true; // Web Audio graph produces the actual audible output
          entry.source = ctx.createMediaStreamSource(remoteStream);
          entry.gain = ctx.createGain();
          entry.gain.gain.value = 0.85;

          if (typeof ctx.createStereoPanner === 'function') {
            entry.panner = ctx.createStereoPanner();
            entry.panner.pan.value = 0;
            entry.source.connect(entry.gain);
            entry.gain.connect(entry.panner);
            entry.panner.connect(ctx.destination);
          } else {
            entry.panner = null;
            entry.source.connect(entry.gain);
            entry.gain.connect(ctx.destination);
          }
        } catch (err) {
          console.warn('[VoiceChat] Web Audio routing failed, falling back to <audio>:', err);
          entry.audio.muted = false;
          entry.audio.volume = 0.85;
          entry.gain = null;
          entry.panner = null;
        }
      } else {
        entry.audio.muted = false;
        entry.audio.volume = 0.85;
      }
    },

    _sendOffer(remoteId, pc, options = {}) {
      return pc.createOffer(Object.assign({ offerToReceiveAudio: true }, options))
        .then(offer => pc.setLocalDescription(offer))
        .then(() => {
          if (typeof NetClient !== 'undefined' && NetClient.connected) {
            NetClient.send({
              t: 'vc_signal',
              to: remoteId,
              kind: 'offer',
              data: pc.localDescription
            });
          }
        })
        .catch(err => console.warn('[VoiceChat] Offer failed:', err));
    },

    _createPeer(remoteId, isInitiator) {
      if (this.peers.has(remoteId)) return this.peers.get(remoteId);
      const iceCfg = this._iceConfig || { iceServers: DEFAULT_ICE_SERVERS, iceCandidatePoolSize: 4 };
      const pc = new RTCPeerConnection(iceCfg);
      const audio = document.createElement('audio');
      audio.autoplay = true;
      audio.playsInline = true;
      audio.muted = false;
      audio.volume = 0.85;
      audio.style.display = 'none';
      document.body.appendChild(audio);

      const entry = {
        pc,
        audio,
        source: null,
        gain: null,
        panner: null,
        pendingIce: [],
        restartTimer: null,
        restarted: false
      };
      this.peers.set(remoteId, entry);

      if (this.stream) {
        this.stream.getTracks().forEach(track => pc.addTrack(track, this.stream));
      }

      pc.onicecandidate = (ev) => {
        if (ev.candidate && typeof NetClient !== 'undefined' && NetClient.connected) {
          NetClient.send({
            t: 'vc_signal',
            to: remoteId,
            kind: 'ice',
            data: ev.candidate
          });
        }
      };

      pc.ontrack = (ev) => {
        if (ev.streams && ev.streams[0]) {
          this._attachRemoteStream(entry, ev.streams[0]);
        } else if (ev.track) {
          this._attachRemoteStream(entry, new MediaStream([ev.track]));
        }
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        if (state === 'connected') {
          if (entry.restartTimer) { clearTimeout(entry.restartTimer); entry.restartTimer = null; }
          entry.restarted = false;
        } else if (state === 'disconnected') {
          if (!entry.restartTimer && !entry.restarted) {
            entry.restartTimer = setTimeout(() => {
              entry.restartTimer = null;
              if (this.peers.get(remoteId) === entry && pc.connectionState !== 'connected') {
                entry.restarted = true;
                this._sendOffer(remoteId, pc, { iceRestart: true });
              }
            }, ICE_RESTART_DELAY_MS);
          }
        } else if (state === 'failed') {
          if (!entry.restarted) {
            entry.restarted = true;
            console.warn('[VoiceChat] Connection failed for', remoteId, '— attempting ICE restart');
            this._sendOffer(remoteId, pc, { iceRestart: true });
          } else {
            console.warn('[VoiceChat] Peer permanently failed:', remoteId);
            this._closePeer(remoteId);
          }
        } else if (state === 'closed') {
          this._closePeer(remoteId);
        }
      };

      if (isInitiator) {
        this._sendOffer(remoteId, pc);
      }

      return entry;
    },

    _closePeer(remoteId) {
      const entry = this.peers.get(remoteId);
      if (!entry) return;
      if (entry.restartTimer) {
        clearTimeout(entry.restartTimer);
        entry.restartTimer = null;
      }
      if (entry.source) { try { entry.source.disconnect(); } catch (_) {} }
      if (entry.gain) { try { entry.gain.disconnect(); } catch (_) {} }
      if (entry.panner) { try { entry.panner.disconnect(); } catch (_) {} }
      try { entry.pc.close(); } catch (_) {}
      try {
        entry.audio.srcObject = null;
        if (entry.audio.parentNode) entry.audio.parentNode.removeChild(entry.audio);
      } catch (_) {}
      this.peers.delete(remoteId);
    },

    onPeers(ids) {
      if (!this.enabled || !Array.isArray(ids)) return;
      for (const id of ids) {
        if (id && id !== NetClient.myId) {
          this._createPeer(id, true);
        }
      }
    },

    onPeerJoin(id) {
      if (!this.enabled || !id || id === NetClient.myId) return;
      // Existing peer waits for offer from the newly joined peer
      this._createPeer(id, false);
    },

    onPeerLeave(id) {
      this._closePeer(id);
    },

    async _flushIce(entry) {
      if (!entry || !entry.pc.remoteDescription || !entry.pc.remoteDescription.type) return;
      const queued = entry.pendingIce.splice(0, entry.pendingIce.length);
      for (const c of queued) {
        try {
          await entry.pc.addIceCandidate(new RTCIceCandidate(c));
        } catch (err) {
          console.warn('[VoiceChat] addIceCandidate failed:', err);
        }
      }
    },

    async onSignal(fromId, kind, data) {
      if (!this.enabled || !fromId || !data) return;
      let entry = this.peers.get(fromId);
      if (!entry) {
        if (kind === 'offer') entry = this._createPeer(fromId, false);
        else return;
      }
      const { pc } = entry;
      try {
        if (kind === 'offer') {
          // Glare resolution: polite peer has lexicographically smaller ID and rolls back
          const polite = String(NetClient.myId || '') < String(fromId);
          if (pc.signalingState !== 'stable') {
            if (!polite) return;
            await pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
          }
          await pc.setRemoteDescription(new RTCSessionDescription(data));
          await this._flushIce(entry);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          if (typeof NetClient !== 'undefined' && NetClient.connected) {
            NetClient.send({
              t: 'vc_signal',
              to: fromId,
              kind: 'answer',
              data: pc.localDescription
            });
          }
        } else if (kind === 'answer') {
          if (pc.signalingState !== 'have-local-offer') return;
          await pc.setRemoteDescription(new RTCSessionDescription(data));
          await this._flushIce(entry);
        } else if (kind === 'ice') {
          if (pc.remoteDescription && pc.remoteDescription.type) {
            await pc.addIceCandidate(new RTCIceCandidate(data));
          } else {
            entry.pendingIce.push(data);
          }
        }
      } catch (err) {
        console.warn('[VoiceChat] Signaling error:', kind, err);
      }
    },

    updateProximity(localPos, remotesMap) {
      if (!this.enabled || !localPos || !remotesMap || this.peers.size === 0) return;
      const yaw = (typeof camera !== 'undefined' && camera && camera.rotation)
        ? camera.rotation.y
        : (typeof player !== 'undefined' && Number.isFinite(player.yaw) ? player.yaw : 0);
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);

      for (const [id, entry] of this.peers.entries()) {
        const rem = remotesMap.get(id);
        let vol = 0;
        let pan = 0;

        if (rem && rem.targetPos && !rem.invisible) {
          const dx = rem.targetPos.x - localPos.x;
          const dy = rem.targetPos.y - localPos.y;
          const dz = rem.targetPos.z - localPos.z;
          const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (dist <= MAX_FULL_DIST) {
            vol = 1.0;
          } else if (dist >= MAX_HEAR_DIST) {
            vol = 0.0;
          } else {
            const t = 1.0 - (dist - MAX_FULL_DIST) / (MAX_HEAR_DIST - MAX_FULL_DIST);
            vol = Math.max(0, Math.min(1, t * t));
          }
          if (dist > 0.5) {
            const dotRight = (dx * rightX + dz * rightZ) / dist;
            pan = Math.max(-0.85, Math.min(0.85, dotRight * 0.85));
          }
        }

        if (entry.gain) {
          entry.gain.gain.value = vol;
        } else if (entry.audio) {
          entry.audio.volume = vol;
        }
        if (entry.panner) {
          entry.panner.pan.value = pan;
        }
      }
    }
  };

  window.addEventListener('load', () => {
    if (window.VoiceChat) window.VoiceChat.init();
  });
})();
