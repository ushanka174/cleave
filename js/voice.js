// Zero-dependency WebRTC P2P Proximity Voice Chat signaled over existing WebSocket
(function () {
  'use strict';

  const ICE_CONFIG = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ]
  };

  const MAX_FULL_DIST = 18;
  const MAX_HEAR_DIST = 115;

  window.VoiceChat = {
    enabled: false,
    stream: null,
    peers: new Map(), // remoteId -> { pc, audio, speaking, level }
    audioCtx: null,
    analyser: null,
    analyserBuf: null,
    selfSpeaking: false,
    _meterTimer: null,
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

    async toggle() {
      if (this.enabled) {
        this.leave(true);
      } else {
        await this.join();
      }
    },

    async join() {
      if (this.enabled) return;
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

      try {
        this.stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true
          },
          video: false
        });
      } catch (err) {
        const msg = err && err.name === 'NotAllowedError'
          ? 'Microphone permission denied'
          : 'Could not access microphone';
        if (typeof showToast === 'function') showToast(msg);
        return;
      }

      this.enabled = true;
      this._startLocalMeter();
      this._syncUI();
      NetClient.send({ t: 'vc_join' });
      if (typeof showToast === 'function') showToast('Voice Chat ON (proximity)');
    },

    leave(notifyServer = true) {
      if (!this.enabled && !this.stream && this.peers.size === 0) return;
      this.enabled = false;
      this.selfSpeaking = false;

      if (this._meterTimer) {
        clearInterval(this._meterTimer);
        this._meterTimer = null;
      }
      if (this.audioCtx) {
        try { this.audioCtx.close(); } catch (_) {}
        this.audioCtx = null;
        this.analyser = null;
        this.analyserBuf = null;
      }
      if (this.stream) {
        this.stream.getTracks().forEach(t => { try { t.stop(); } catch (_) {} });
        this.stream = null;
      }
      for (const id of Array.from(this.peers.keys())) {
        this._closePeer(id);
      }
      if (notifyServer && typeof NetClient !== 'undefined' && NetClient.connected) {
        NetClient.send({ t: 'vc_leave' });
        if (typeof showToast === 'function') showToast('Voice Chat OFF');
      }
      this._syncUI();
    },

    onDisconnect() {
      if (this.enabled || this.stream || this.peers.size > 0) {
        this.leave(false);
      }
    },

    _startLocalMeter() {
      if (!this.stream) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.audioCtx = new AC();
        const src = this.audioCtx.createMediaStreamSource(this.stream);
        this.analyser = this.audioCtx.createAnalyser();
        this.analyser.fftSize = 256;
        src.connect(this.analyser);
        this.analyserBuf = new Uint8Array(this.analyser.frequencyBinCount);
        this._meterTimer = setInterval(() => {
          if (!this.analyser || !this.analyserBuf) return;
          this.analyser.getByteFrequencyData(this.analyserBuf);
          let sum = 0;
          for (let i = 0; i < this.analyserBuf.length; i++) sum += this.analyserBuf[i];
          const avg = sum / this.analyserBuf.length;
          const speaking = avg > 14;
          if (speaking !== this.selfSpeaking) {
            this.selfSpeaking = speaking;
            this._syncUI();
            if (typeof NetClient !== 'undefined' && NetClient.connected) {
              NetClient.send({ t: 'vc_speaking', speaking });
            }
          }
        }, 90);
      } catch (_) {}
    },

    _createPeer(remoteId, isInitiator) {
      if (this.peers.has(remoteId)) return this.peers.get(remoteId);
      const pc = new RTCPeerConnection(ICE_CONFIG);
      const audio = document.createElement('audio');
      audio.autoplay = true;
      audio.playsInline = true;
      audio.volume = 0.85;
      audio.style.display = 'none';
      document.body.appendChild(audio);

      const entry = { pc, audio, pendingIce: [] };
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
          audio.srcObject = ev.streams[0];
          const p = audio.play();
          if (p && p.catch) p.catch(() => {});
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          this._closePeer(remoteId);
        }
      };

      if (isInitiator) {
        pc.createOffer({ offerToReceiveAudio: true })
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
          .catch(() => {});
      }

      return entry;
    },

    _closePeer(remoteId) {
      const entry = this.peers.get(remoteId);
      if (!entry) return;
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
          await pc.setRemoteDescription(new RTCSessionDescription(data));
          for (const c of entry.pendingIce) {
            try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch (_) {}
          }
          entry.pendingIce.length = 0;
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
          await pc.setRemoteDescription(new RTCSessionDescription(data));
          for (const c of entry.pendingIce) {
            try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch (_) {}
          }
          entry.pendingIce.length = 0;
        } else if (kind === 'ice') {
          if (pc.remoteDescription && pc.remoteDescription.type) {
            await pc.addIceCandidate(new RTCIceCandidate(data));
          } else {
            entry.pendingIce.push(data);
          }
        }
      } catch (_) {}
    },

    updateProximity(localPos, remotesMap) {
      if (!this.enabled || !localPos || !remotesMap || this.peers.size === 0) return;
      for (const [id, entry] of this.peers.entries()) {
        const rem = remotesMap.get(id);
        if (!rem || !rem.targetPos) {
          entry.audio.volume = 0;
          continue;
        }
        const dx = rem.targetPos.x - localPos.x;
        const dy = rem.targetPos.y - localPos.y;
        const dz = rem.targetPos.z - localPos.z;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dist <= MAX_FULL_DIST) {
          entry.audio.volume = 1.0;
        } else if (dist >= MAX_HEAR_DIST) {
          entry.audio.volume = 0.0;
        } else {
          const t = 1.0 - (dist - MAX_FULL_DIST) / (MAX_HEAR_DIST - MAX_FULL_DIST);
          entry.audio.volume = Math.max(0, Math.min(1, t * t));
        }
      }
    }
  };

  window.addEventListener('load', () => {
    if (window.VoiceChat) window.VoiceChat.init();
  });
})();
