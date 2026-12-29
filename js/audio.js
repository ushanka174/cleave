// Original Web Audio API procedural SFX & looping ambient duel soundtrack (zero copyrighted audio clips)
    const AudioFX = {
      ctx: null, muted: false, noiseBuf: null,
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
        if (!this.noiseBuf) this.buildNoiseBuffer();
        if (!this.bgmGain) {
          this.bgmGain = this.ctx.createGain();
          this.bgmGain.gain.value = this.muted ? 0 : 0.14;
          this.bgmGain.connect(this.ctx.destination);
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

      buildNoiseBuffer() {
        const len = Math.floor(this.ctx.sampleRate * 1.0);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;
      },

      setMuted(m) {
        this.muted = m;
        if (m) {
          this.setFootsteps(false, false);
          this.setClimbing(false);
        }
        if (this.bgmGain && this.ctx) {
          this.bgmGain.gain.setTargetAtTime(m ? 0.0001 : 0.14, this.ctx.currentTime, 0.06);
        }
      },

      // Original D-Dorian duel ostinato synthesized gently in real time (zero external audio files)
      startBgmLoop() {
        if (this.bgmTimer) return;
        const bassNotes = [73.42, 73.42, 87.31, 87.31, 65.41, 65.41, 82.41, 73.42]; // D2 F2 C2 E2
        const arpNotes  = [293.66, 349.23, 440.00, 392.00, 329.63, 293.66, 261.63, 329.63,
                           293.66, 349.23, 523.25, 440.00, 392.00, 349.23, 329.63, 293.66];
        const stepMs = 240; // ~125 BPM 8th notes
        this.bgmTimer = setInterval(() => {
          if (this.muted || !this.ctx || !this.bgmGain || this.ctx.state !== 'running') return;
          const now = this.ctx.currentTime;
          const s = this.bgmStep++;

          // Warm plucked harp/lute arpeggio
          const af = arpNotes[s % arpNotes.length];
          const ao = this.ctx.createOscillator();
          const ag = this.ctx.createGain();
          const afFilter = this.ctx.createBiquadFilter();
          ao.type = 'triangle';
          ao.frequency.setValueAtTime(af, now);
          afFilter.type = 'lowpass';
          afFilter.frequency.setValueAtTime(1400, now);
          afFilter.frequency.exponentialRampToValueAtTime(420, now + 0.22);
          ag.gain.setValueAtTime(0.0001, now);
          ag.gain.linearRampToValueAtTime(0.16, now + 0.01);
          ag.gain.exponentialRampToValueAtTime(0.0001, now + 0.23);
          ao.connect(afFilter); afFilter.connect(ag); ag.connect(this.bgmGain);
          ao.start(now); ao.stop(now + 0.26);

          // Deep soft pulsing bass on every half-measure
          if (s % 4 === 0) {
            const bf = bassNotes[Math.floor(s / 4) % bassNotes.length];
            const bo = this.ctx.createOscillator();
            const bg = this.ctx.createGain();
            bo.type = 'sine';
            bo.frequency.setValueAtTime(bf, now);
            bg.gain.setValueAtTime(0.0001, now);
            bg.gain.linearRampToValueAtTime(0.28, now + 0.04);
            bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
            bo.connect(bg); bg.connect(this.bgmGain);
            bo.start(now); bo.stop(now + 0.9);
          }

          // Distant soft fifth pad swell every 16 steps
          if (s % 16 === 0) {
            [146.83, 220.00, 261.63].forEach((pf, idx) => {
              const po = this.ctx.createOscillator();
              const pg = this.ctx.createGain();
              const flt = this.ctx.createBiquadFilter();
              po.type = 'sawtooth';
              po.frequency.setValueAtTime(pf, now);
              flt.type = 'lowpass';
              flt.frequency.setValueAtTime(520, now);
              pg.gain.setValueAtTime(0.0001, now);
              pg.gain.linearRampToValueAtTime(idx === 0 ? 0.07 : 0.045, now + 0.6);
              pg.gain.exponentialRampToValueAtTime(0.0001, now + 3.6);
              po.connect(flt); flt.connect(pg); pg.connect(this.bgmGain);
              po.start(now); po.stop(now + 3.7);
            });
          }

          // Light muted frame-drum pulse
          if (s % 2 === 0 && this.noiseBuf) {
            const src = this.ctx.createBufferSource();
            src.buffer = this.noiseBuf;
            const flt = this.ctx.createBiquadFilter();
            flt.type = 'bandpass';
            flt.frequency.value = (s % 4 === 0) ? 160 : 420;
            flt.Q.value = 1.6;
            const g = this.ctx.createGain();
            g.gain.setValueAtTime((s % 4 === 0) ? 0.14 : 0.06, now);
            g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
            src.connect(flt); flt.connect(g); g.connect(this.bgmGain);
            src.start(now, Math.random() * 0.4, 0.08);
          }
        }, stepMs);
      },

      noiseBurst(fStart, fEnd, dur, vol = 0.25, q = 1.4, delay = 0, type = 'bandpass') {
        if (this.muted || !this.ctx || !this.noiseBuf) return;
        const now = this.ctx.currentTime + delay;
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const flt = this.ctx.createBiquadFilter();
        flt.type = type;
        flt.Q.value = q;
        flt.frequency.setValueAtTime(fStart, now);
        if (fEnd !== fStart) flt.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd), now + dur);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(vol, now + Math.min(0.015, dur * 0.2));
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        src.connect(flt); flt.connect(g); g.connect(this.ctx.destination);
        src.start(now, Math.random() * Math.max(0.05, 0.9 - dur), dur + 0.02);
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

      playStepTap() {
        if (this.muted || !this.ctx) return;
        this.stepAlt = !this.stepAlt;
        const baseF = this.stepAlt ? 190 : 225;
        this.noiseBurst(baseF * 4.5, baseF * 1.4, 0.055, this.stepFast ? 0.14 : 0.095, 1.8, 0, 'bandpass');
        this.tone(baseF, 72, 0.05, 'triangle', this.stepFast ? 0.055 : 0.038);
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
          }, sprinting ? 235 : 300);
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
            this.noiseBurst(950, 380, 0.045, 0.085, 2.2);
            this.tone(310, 140, 0.045, 'triangle', 0.04);
          };
          tick();
          this.climbTimer = setInterval(tick, 210);
        }
      },

      slash() {
        const pitch = 0.94 + Math.random() * 0.14;
        this.noiseBurst(2200 * pitch, 460 * pitch, 0.15, 0.24, 1.35, 0, 'bandpass');
        this.tone(1180 * pitch, 480 * pitch, 0.11, 'triangle', 0.045);
      },

      lunge() {
        const pitch = 0.95 + Math.random() * 0.1;
        this.noiseBurst(850 * pitch, 2800 * pitch, 0.16, 0.26, 1.2, 0, 'bandpass');
        this.noiseBurst(2400 * pitch, 420 * pitch, 0.18, 0.18, 1.1, 0.09, 'bandpass');
        this.tone(540 * pitch, 1420 * pitch, 0.13, 'sawtooth', 0.045);
        this.tone(1080 * pitch, 1960 * pitch, 0.11, 'sine', 0.04, 0.04);
      },

      unsheath() {
        this.noiseBurst(3800, 1650, 0.14, 0.12, 3.2, 0, 'bandpass');
        this.tone(1320, 2640, 0.18, 'sine', 0.045);
        this.tone(1980, 3120, 0.16, 'triangle', 0.025, 0.03);
      },

      jump() {
        const p = 0.95 + Math.random() * 0.1;
        this.noiseBurst(600 * p, 1400 * p, 0.09, 0.09, 1.4, 0, 'bandpass');
        this.tone(210 * p, 470 * p, 0.12, 'triangle', 0.085);
      },

      land() {
        const p = 0.92 + Math.random() * 0.14;
        this.noiseBurst(520 * p, 120 * p, 0.085, 0.16, 1.0, 0, 'lowpass');
        this.tone(135 * p, 52, 0.09, 'sine', 0.12);
      },

      hit() {
        const p = 0.92 + Math.random() * 0.16;
        this.noiseBurst(1900 * p, 360 * p, 0.09, 0.18, 1.2, 0, 'bandpass');
        this.tone(1280 * p, 610 * p, 0.08, 'triangle', 0.08);
        this.tone(1960 * p, 920 * p, 0.06, 'sine', 0.05);
        this.tone(220, 82, 0.11, 'triangle', 0.11);
      },

      ko() {
        this.noiseBurst(1600, 220, 0.22, 0.22, 0.9, 0, 'lowpass');
        this.tone(330, 110, 0.18, 'sawtooth', 0.075);
        this.tone(440, 659.25, 0.16, 'triangle', 0.095, 0.05);
        this.tone(880, 1174.66, 0.26, 'triangle', 0.085, 0.14);
      },

      respawn() {
        this.tone(392, 587.33, 0.14, 'triangle', 0.06);
        this.unsheath();
      },

      flip() {
        this.noiseBurst(900, 1800, 0.12, 0.09, 1.5, 0, 'bandpass');
        this.tone(280, 620, 0.14, 'triangle', 0.065);
        this.tone(620, 300, 0.14, 'triangle', 0.055, 0.14);
      }
    };

    let toastTimer = null;
