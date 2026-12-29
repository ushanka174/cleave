// Procedural Web Audio API SFX & ambient duel soundtrack with convolution reverb & dynamics compression
    const AudioFX = {
      ctx: null, master: null, comp: null, reverb: null, reverbSend: null,
      muted: false, noiseBuf: null,
      stepTimer: null, stepAlt: false, stepActive: false, stepFast: false,
      climbTimer: null, climbActive: false,
      bgmTimer: null, bgmStep: 0, bgmGain: null, bgmStarted: false,
      unsheathedOnce: false,

      unlock() {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) this.ctx = new AC();
        }
        if (!this.ctx) return;
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});

        if (!this.master) {
          // Gentle bus compressor keeps sword clangs, footsteps, and music cohesive
          this.comp = this.ctx.createDynamicsCompressor();
          this.comp.threshold.value = -16;
          this.comp.knee.value = 18;
          this.comp.ratio.value = 3.5;
          this.comp.attack.value = 0.004;
          this.comp.release.value = 0.14;

          this.master = this.ctx.createGain();
          this.master.gain.value = this.muted ? 0.0001 : 0.92;
          this.master.connect(this.comp);
          this.comp.connect(this.ctx.destination);

          // Shared open-air stone arena reverb (synthesized impulse response, zero external files)
          this.reverb = this.buildArenaReverb(1.35, 3.2);
          this.reverbSend = this.ctx.createGain();
          this.reverbSend.gain.value = 0.24;
          this.reverbSend.connect(this.reverb);
          this.reverb.connect(this.master);
        }

        if (!this.noiseBuf) this.buildNoiseBuffer();
        if (!this.bgmGain) {
          this.bgmGain = this.ctx.createGain();
          this.bgmGain.gain.value = this.muted ? 0.0001 : 0.11;
          this.bgmGain.connect(this.master);
          this.bgmGain.connect(this.reverbSend);
        }
        if (!this.bgmStarted) {
          this.bgmStarted = true;
          this.startBgmLoop();
        }
        if (!this.unsheathedOnce && !this.muted) {
          this.unsheathedOnce = true;
          this.unsheath();
        }
      },

      buildArenaReverb(duration = 1.35, decay = 3.2) {
        const sr = this.ctx.sampleRate;
        const len = Math.floor(sr * duration);
        const ir = this.ctx.createBuffer(2, len, sr);
        for (let ch = 0; ch < 2; ch++) {
          const data = ir.getChannelData(ch);
          let last = 0;
          for (let i = 0; i < len; i++) {
            const t = i / len;
            // Mild one-pole darkening so tail sounds like warm open stone, not bright hiss
            const white = Math.random() * 2 - 1;
            last = last * 0.45 + white * 0.55;
            data[i] = last * Math.pow(1 - t, decay) * 0.55;
          }
        }
        const conv = this.ctx.createConvolver();
        conv.buffer = ir;
        return conv;
      },

      buildNoiseBuffer() {
        const len = Math.floor(this.ctx.sampleRate * 1.5);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;
      },

      setMuted(m) {
        this.muted = m;
        if (typeof MusicEngine !== 'undefined' && MusicEngine.syncVolume) MusicEngine.syncVolume();
        if (m) {
          this.setFootsteps(false, false);
          this.setClimbing(false);
        }
        if (this.master && this.ctx) {
          this.master.gain.setTargetAtTime(m ? 0.0001 : 0.92, this.ctx.currentTime, 0.04);
        }
        if (this.bgmGain && this.ctx) {
          this.bgmGain.gain.setTargetAtTime(m ? 0.0001 : 0.11, this.ctx.currentTime, 0.06);
        }
      },

      _connect(node, wet = 0.25) {
        if (!this.master) { node.connect(this.ctx.destination); return; }
        node.connect(this.master);
        if (wet > 0 && this.reverbSend) {
          const s = this.ctx.createGain();
          s.gain.value = wet;
          node.connect(s);
          s.connect(this.reverbSend);
        }
      },

      // Filtered noise burst helper with optional reverb send
      noiseBurst(fStart, fEnd, dur, vol = 0.22, q = 1.4, delay = 0, type = 'bandpass', wet = 0.22) {
        if (this.muted || !this.ctx || !this.noiseBuf) return;
        const now = this.ctx.currentTime + delay;
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const flt = this.ctx.createBiquadFilter();
        flt.type = type;
        flt.Q.value = q;
        flt.frequency.setValueAtTime(Math.max(40, fStart), now);
        if (fEnd !== fStart) flt.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd), now + dur);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(vol, now + Math.min(0.012, dur * 0.18));
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        src.connect(flt);
        flt.connect(g);
        this._connect(g, wet);
        src.start(now, Math.random() * Math.max(0.05, 1.3 - dur), dur + 0.04);
      },

      // Layered resonant oscillator with optional filter & reverb send
      tone(f0, f1, dur, type = 'sine', vol = 0.08, delay = 0, wet = 0.28, lpHz = 0) {
        if (this.muted || !this.ctx) return;
        const now = this.ctx.currentTime + delay;
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(Math.max(20, f0), now);
        if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + dur);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(vol, now + Math.min(0.008, dur * 0.15));
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        if (lpHz > 0) {
          const flt = this.ctx.createBiquadFilter();
          flt.type = 'lowpass';
          flt.frequency.value = lpHz;
          o.connect(flt);
          flt.connect(g);
        } else {
          o.connect(g);
        }
        this._connect(g, wet);
        o.start(now);
        o.stop(now + dur + 0.04);
      },

      // Inharmonic metallic steel ring (layered partials emulate a forged sword blade)
      steelRing(baseHz, dur = 0.26, vol = 0.05, delay = 0, wet = 0.45) {
        if (this.muted || !this.ctx) return;
        const ratios = [1.0, 1.49, 2.31, 3.17];
        const gains  = [1.0, 0.55, 0.32, 0.18];
        ratios.forEach((r, i) => {
          this.tone(baseHz * r, baseHz * r * 0.992, dur * (1 - i * 0.14), 'sine', vol * gains[i], delay, wet);
        });
      },

      // Atmospheric D-Dorian duel ostinato (warm plucked strings + deep cello-like drone + muffled drum)
      startBgmLoop() {
        if (this.bgmTimer) return;
        const bassNotes = [73.42, 73.42, 87.31, 87.31, 65.41, 65.41, 82.41, 73.42];
        const arpNotes  = [293.66, 349.23, 440.00, 392.00, 329.63, 293.66, 261.63, 329.63,
                           293.66, 349.23, 523.25, 440.00, 392.00, 349.23, 329.63, 293.66];
        const stepMs = 250;
        this.bgmTimer = setInterval(() => {
          if (this.muted || !this.ctx || !this.bgmGain || this.ctx.state !== 'running') return;
          const now = this.ctx.currentTime;
          const s = this.bgmStep++;

          // Soft plucked lute harmonic
          const af = arpNotes[s % arpNotes.length];
          const ao = this.ctx.createOscillator();
          const ag = this.ctx.createGain();
          const afFlt = this.ctx.createBiquadFilter();
          ao.type = 'triangle';
          ao.frequency.setValueAtTime(af, now);
          afFlt.type = 'lowpass';
          afFlt.frequency.setValueAtTime(1100, now);
          afFlt.frequency.exponentialRampToValueAtTime(320, now + 0.32);
          ag.gain.setValueAtTime(0.0001, now);
          ag.gain.linearRampToValueAtTime(0.11, now + 0.014);
          ag.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
          ao.connect(afFlt); afFlt.connect(ag); ag.connect(this.bgmGain);
          ao.start(now); ao.stop(now + 0.4);

          // Warm low bass pulse
          if (s % 4 === 0) {
            const bf = bassNotes[Math.floor(s / 4) % bassNotes.length];
            const bo = this.ctx.createOscillator();
            const bg = this.ctx.createGain();
            bo.type = 'sine';
            bo.frequency.setValueAtTime(bf, now);
            bg.gain.setValueAtTime(0.0001, now);
            bg.gain.linearRampToValueAtTime(0.24, now + 0.06);
            bg.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);
            bo.connect(bg); bg.connect(this.bgmGain);
            bo.start(now); bo.stop(now + 1.1);
          }

          // Distant pad chord swell
          if (s % 16 === 0) {
            [146.83, 220.00, 261.63].forEach((pf, idx) => {
              const po = this.ctx.createOscillator();
              const pg = this.ctx.createGain();
              const flt = this.ctx.createBiquadFilter();
              po.type = 'sawtooth';
              po.frequency.setValueAtTime(pf, now);
              flt.type = 'lowpass';
              flt.frequency.setValueAtTime(380, now);
              pg.gain.setValueAtTime(0.0001, now);
              pg.gain.linearRampToValueAtTime(idx === 0 ? 0.048 : 0.03, now + 0.9);
              pg.gain.exponentialRampToValueAtTime(0.0001, now + 4.1);
              po.connect(flt); flt.connect(pg); pg.connect(this.bgmGain);
              po.start(now); po.stop(now + 4.2);
            });
          }

          // Muted leather frame drum
          if (s % 2 === 0 && this.noiseBuf) {
            const src = this.ctx.createBufferSource();
            src.buffer = this.noiseBuf;
            const flt = this.ctx.createBiquadFilter();
            flt.type = 'lowpass';
            flt.frequency.value = (s % 4 === 0) ? 210 : 380;
            const g = this.ctx.createGain();
            g.gain.setValueAtTime((s % 4 === 0) ? 0.14 : 0.055, now);
            g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
            src.connect(flt); flt.connect(g); g.connect(this.bgmGain);
            src.start(now, Math.random() * 0.6, 0.1);
          }
        }, stepMs);
      },

      // Crisp randomized stone footstep: low heel thud + gritty sole scuff
      playStepTap() {
        if (this.muted || !this.ctx) return;
        this.stepAlt = !this.stepAlt;
        const jitter = 0.88 + Math.random() * 0.24;
        const base = (this.stepAlt ? 165 : 192) * jitter;
        const vol = this.stepFast ? 0.15 : 0.10;
        // Heel contact thud
        this.noiseBurst(320 * jitter, 95 * jitter, 0.06, vol, 0.8, 0, 'lowpass', 0.14);
        this.tone(base, 58, 0.048, 'sine', vol * 0.42, 0, 0.08);
        // Subtle stone grit scuff
        this.noiseBurst(2100 * jitter, 900 * jitter, 0.045, vol * 0.34, 1.8, 0.008, 'bandpass', 0.18);
      },

      setFootsteps(active, sprinting) {
        this.stepActive = Boolean(active && !this.muted);
        this.stepFast = Boolean(sprinting);
        if (!this.stepActive) {
          if (this.stepTimer) { clearInterval(this.stepTimer); this.stepTimer = null; }
          return;
        }
        if (!this.stepTimer) {
          this.playStepTap();
          this.stepTimer = setInterval(() => {
            if (!this.stepActive) { clearInterval(this.stepTimer); this.stepTimer = null; return; }
            this.playStepTap();
          }, sprinting ? 235 : 305);
        }
      },

      setClimbing(active) {
        this.climbActive = Boolean(active && !this.muted);
        if (!this.climbActive) {
          if (this.climbTimer) { clearInterval(this.climbTimer); this.climbTimer = null; }
          return;
        }
        if (!this.climbTimer) {
          const tick = () => {
            if (!this.climbActive) { clearInterval(this.climbTimer); this.climbTimer = null; return; }
            const j = 0.9 + Math.random() * 0.2;
            this.noiseBurst(680 * j, 220 * j, 0.05, 0.11, 1.4, 0, 'bandpass', 0.18);
            this.tone(240 * j, 95, 0.045, 'triangle', 0.055, 0, 0.12, 600);
          };
          tick();
          this.climbTimer = setInterval(tick, 220);
        }
      },

      // Realistic air-cutting sword slash + subtle edge whistle
      slash() {
        const p = 0.92 + Math.random() * 0.16;
        // Heavy low air rush
        this.noiseBurst(750 * p, 240 * p, 0.17, 0.24, 0.75, 0, 'lowpass', 0.28);
        // Sharp blade edge cutting through air
        this.noiseBurst(2800 * p, 620 * p, 0.14, 0.26, 2.2, 0.012, 'bandpass', 0.34);
        // Subtle steel shimmer tail
        this.steelRing(1120 * p, 0.14, 0.014, 0.02, 0.35);
      },

      // Heavy two-stage thrust lunge: coiled draw + piercing rush + bright blade ring
      lunge() {
        const p = 0.94 + Math.random() * 0.12;
        this.noiseBurst(620 * p, 2600 * p, 0.14, 0.20, 1.1, 0, 'bandpass', 0.30);
        this.noiseBurst(3400 * p, 480 * p, 0.22, 0.28, 1.6, 0.075, 'bandpass', 0.38);
        this.noiseBurst(900 * p, 180 * p, 0.20, 0.22, 0.8, 0.075, 'lowpass', 0.25);
        this.steelRing(880 * p, 0.24, 0.028, 0.08, 0.45);
      },

      // Metallic scabbard unsheath draw
      unsheath() {
        const p = 0.96 + Math.random() * 0.08;
        this.noiseBurst(4600 * p, 1750 * p, 0.19, 0.14, 4.2, 0, 'bandpass', 0.42);
        this.steelRing(1480 * p, 0.36, 0.032, 0.02, 0.55);
      },

      // Natural soft push-off jump
      jump() {
        const p = 0.92 + Math.random() * 0.16;
        this.noiseBurst(420 * p, 980 * p, 0.10, 0.11, 1.1, 0, 'bandpass', 0.18);
        this.tone(145 * p, 290 * p, 0.11, 'sine', 0.06, 0, 0.12);
      },

      // Weighty stone landing thud + boot grit
      land() {
        const p = 0.9 + Math.random() * 0.2;
        this.noiseBurst(460 * p, 85 * p, 0.11, 0.24, 0.8, 0, 'lowpass', 0.22);
        this.noiseBurst(1600 * p, 520 * p, 0.07, 0.08, 1.6, 0.006, 'bandpass', 0.20);
        this.tone(110 * p, 42, 0.12, 'sine', 0.16, 0, 0.16);
      },

      // Crisp steel impact clang + dull body thump
      hit() {
        const p = 0.9 + Math.random() * 0.2;
        // Impact punch
        this.tone(185 * p, 58, 0.11, 'sine', 0.18, 0, 0.15);
        this.noiseBurst(2400 * p, 420 * p, 0.09, 0.24, 1.3, 0, 'bandpass', 0.32);
        // Forged blade ring
        this.steelRing(980 * p, 0.30, 0.052, 0, 0.50);
      },

      // Dramatic KO impact + resonant metallic fade + ascending chord
      ko() {
        this.tone(140, 38, 0.32, 'sine', 0.26, 0, 0.35);
        this.noiseBurst(1900, 180, 0.28, 0.26, 0.85, 0, 'lowpass', 0.42);
        this.steelRing(620, 0.55, 0.045, 0.01, 0.60);
        this.tone(440, 440, 0.22, 'triangle', 0.065, 0.08, 0.45, 1600);
        this.tone(659.25, 659.25, 0.32, 'triangle', 0.058, 0.15, 0.50, 1800);
      },

      respawn() {
        this.tone(293.66, 440, 0.18, 'triangle', 0.055, 0, 0.40, 1400);
        this.unsheath();
      },

      flip() {
        this.noiseBurst(520, 1450, 0.14, 0.11, 1.2, 0, 'bandpass', 0.22);
        this.noiseBurst(1450, 420, 0.14, 0.09, 1.2, 0.13, 'bandpass', 0.22);
      },

      playClash() {
        this.noiseBurst(3800, 1200, 0.09, 0.22, 1.4, 0, 'bandpass', 0.35);
        this.steelRing(1560, 0.36, 0.068, 0, 0.58);
        this.steelRing(2180, 0.28, 0.045, 0.008, 0.50);
      }
    };

    let toastTimer = null;
