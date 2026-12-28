// Web Audio API SFX manager + looping Darkness Dueling OST
    // ---------------- Real Roblox SFX (Web Audio API) ----------------
    const AudioFX = {
      ctx: null, muted: false, buffers: {}, decoded: false, decoding: false,
      stepSrc: null, stepGain: null, climbSrc: null, climbGain: null, unsheathedOnce: false,
      bgm: null, bgmStarted: false,
      unlock() {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) this.ctx = new AC();
        }
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        if (this.ctx && !this.decoded && !this.decoding) this.decodeAll();
        if (!this.bgm) {
          this.bgm = new Audio(SFOTH_MUSIC_SRC);
          this.bgm.loop = true;
          this.bgm.volume = 0.28;
          this.bgm.muted = this.muted;
        }
        if (!this.bgmStarted && !this.muted) {
          this.bgm.play().then(() => { this.bgmStarted = true; }).catch(() => {});
        }
      },
      setMuted(m) {
        this.muted = m;
        if (m) { this.setFootsteps(false, false); this.setClimbing(false); }
        if (this.bgm) {
          this.bgm.muted = m;
          if (!m && this.bgm.paused) {
            this.bgm.play().then(() => { this.bgmStarted = true; }).catch(() => {});
          }
        }
      },
      decodeAll() {
        this.decoding = true;
        const entries = Object.entries(EMBEDDED_AUDIO);
        Promise.all(entries.map(([key, b64]) => {
          const bin = atob(b64), bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          return this.ctx.decodeAudioData(bytes.buffer)
            .then(buf => { this.buffers[key] = buf; })
            .catch(() => {});
        })).then(() => {
          this.decoded = true;
          this.decoding = false;
          if (!this.unsheathedOnce && !this.muted) {
            this.unsheathedOnce = true;
            this.unsheath();
          }
        });
      },
      playBuf(key, vol = 0.55, rate = 1.0) {
        if (this.muted || !this.ctx || !this.buffers[key]) return false;
        const src = this.ctx.createBufferSource();
        const gain = this.ctx.createGain();
        src.buffer = this.buffers[key];
        src.playbackRate.value = rate;
        gain.gain.value = vol;
        src.connect(gain);
        gain.connect(this.ctx.destination);
        src.start(0);
        return true;
      },
      setFootsteps(active, sprinting) {
        if (this.muted || !this.ctx || !this.buffers.footsteps || !active) {
          if (this.stepSrc) {
            try { this.stepGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.04); } catch (_) {}
          }
          return;
        }
        if (!this.stepSrc) {
          this.stepSrc = this.ctx.createBufferSource();
          this.stepGain = this.ctx.createGain();
          this.stepSrc.buffer = this.buffers.footsteps;
          this.stepSrc.loop = true;
          this.stepGain.gain.value = 0.0001;
          this.stepSrc.connect(this.stepGain);
          this.stepGain.connect(this.ctx.destination);
          this.stepSrc.start(0);
        }
        this.stepSrc.playbackRate.setTargetAtTime(sprinting ? 1.24 : 0.96, this.ctx.currentTime, 0.05);
        this.stepGain.gain.setTargetAtTime(sprinting ? 0.48 : 0.34, this.ctx.currentTime, 0.04);
      },
      setClimbing(active) {
        if (this.muted || !this.ctx || !this.buffers.climb || !active) {
          if (this.climbSrc) {
            try { this.climbGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.04); } catch (_) {}
          }
          return;
        }
        if (!this.climbSrc) {
          this.climbSrc = this.ctx.createBufferSource();
          this.climbGain = this.ctx.createGain();
          this.climbSrc.buffer = this.buffers.climb;
          this.climbSrc.loop = true;
          this.climbGain.gain.value = 0.0001;
          this.climbSrc.connect(this.climbGain);
          this.climbGain.connect(this.ctx.destination);
          this.climbSrc.start(0);
        }
        this.climbSrc.playbackRate.setTargetAtTime(1.12, this.ctx.currentTime, 0.05);
        this.climbGain.gain.setTargetAtTime(0.42, this.ctx.currentTime, 0.04);
      },
      tone(f0, f1, dur, type = 'sine', vol = 0.1, delay = 0) {
        if (this.muted || !this.ctx) return;
        const now = this.ctx.currentTime + delay;
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = type; o.frequency.setValueAtTime(f0, now);
        if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + dur);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(vol, now + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        o.connect(g); g.connect(this.ctx.destination);
        o.start(now); o.stop(now + dur + 0.02);
      },
      slash() {
        if (!this.playBuf('slash', 0.62, 0.95 + Math.random() * 0.12)) {
          this.tone(980, 320, 0.11, 'sawtooth', 0.06);
        }
      },
      lunge() {
        if (!this.playBuf('lunge', 0.68, 0.98 + Math.random() * 0.06)) {
          this.tone(520, 1480, 0.12, 'sawtooth', 0.08);
        }
      },
      unsheath() {
        if (!this.playBuf('unsheath', 0.52, 1.0)) {
          this.tone(600, 1600, 0.12, 'triangle', 0.07);
        }
      },
      jump() {
        if (!this.playBuf('jump', 0.45, 0.96 + Math.random() * 0.08)) {
          this.tone(240, 520, 0.13, 'triangle', 0.1);
        }
      },
      land() {
        this.playBuf('land', 0.48, 0.95 + Math.random() * 0.1);
      },
      hit() {
        this.tone(1400 + Math.random()*250, 480, 0.08, 'square', 0.07);
        this.tone(240, 90, 0.11, 'triangle', 0.11);
      },
      ko() {
        this.tone(360, 140, 0.16, 'sawtooth', 0.08);
        this.tone(523, 784, 0.16, 'triangle', 0.1, 0.05);
        this.tone(1046, 1046, 0.24, 'triangle', 0.1, 0.14);
      },
      respawn() { this.unsheath(); },
      flip() { this.tone(300, 660, 0.16, 'triangle', 0.08); this.tone(660, 320, 0.16, 'triangle', 0.07, 0.16); }
    };

    let toastTimer = null;
