// Cleave Procedural OST — Web Audio API Lookahead Scheduler (zero external audio files)
// Epic Fiery Sky-Arena soundtrack in D Minor (118 BPM)
(function () {
  'use strict';

  let BPM = 118;
  let STEP_SEC = (60 / BPM) / 4; // 16th note duration
  const LOOKAHEAD_SEC = 0.14;
  const TICK_MS = 25;

  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  // 8-bar progression in D minor (MIDI roots & triads/7ths)
  // Bars 0-3: Dm - Bb - C - Am  (Tension / Verse)
  // Bars 4-7: Dm - Bb - F - A7  (Heroic / Duel Chorus)
  let CHORDS = [
    { root: 38, notes: [50, 53, 57, 62] }, // Dm
    { root: 34, notes: [46, 50, 53, 58] }, // Bb
    { root: 36, notes: [48, 52, 55, 60] }, // C
    { root: 33, notes: [45, 48, 52, 57] }, // Am
    { root: 38, notes: [50, 53, 57, 62] }, // Dm
    { root: 34, notes: [46, 50, 53, 58] }, // Bb
    { root: 41, notes: [53, 57, 60, 65] }, // F
    { root: 33, notes: [45, 49, 52, 55] }  // A7
  ];

  // 16th-note arp index patterns into chord.notes (0..3)
  let ARP_PATTERN = [0, 2, 1, 3, 2, 3, 1, 2, 0, 1, 2, 3, 2, 1, 3, 2];

  // Heroic lead melody (8 bars x 16 steps; null = rest)
  let MELODY = [
    // Bar 0 (Dm)
    62, null, null, null, 65, null, 69, null, 67, null, 65, null, 62, null, null, null,
    // Bar 1 (Bb)
    70, null, null, null, 69, null, 65, null, 62, null, 65, null, 67, null, null, null,
    // Bar 2 (C)
    67, null, null, null, 69, null, 72, null, 70, null, 69, null, 67, null, 64, null,
    // Bar 3 (Am)
    64, null, null, null, 62, null, 60, null, 62, null, null, null, 57, null, null, null,
    // Bar 4 (Dm - Chorus)
    74, null, 72, null, 69, null, 70, null, 72, null, null, null, 74, null, 77, null,
    // Bar 5 (Bb)
    74, null, null, null, 70, null, 69, null, 65, null, 67, null, 69, null, null, null,
    // Bar 6 (F)
    77, null, 76, null, 74, null, 72, null, 69, null, 72, null, 74, null, null, null,
    // Bar 7 (A7 turnaround)
    73, null, null, null, 76, null, 73, null, 69, null, 67, null, 64, null, 62, null
  ];

  // Reusable white noise buffer for snare & hi-hat
  let _noiseBuf = null;
  function getNoiseBuffer(ctx) {
    if (_noiseBuf) return _noiseBuf;
    const len = ctx.sampleRate * 0.5;
    _noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = _noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return _noiseBuf;
  }

  window.MusicEngine = {
    enabled: true,
    playing: false,
    ctx: null,
    masterGain: null,
    delayNode: null,
    delayGain: null,
    comp: null,
    timerId: null,
    nextNoteTime: 0,
    step: 0, // 0..127 (8 bars of 16th notes)
    volume: 0.24,

    loadConfig(cfg) {
      if (!cfg || typeof cfg !== 'object') return;
      if (typeof cfg.bpm === 'number' && cfg.bpm > 40 && cfg.bpm < 240) {
        BPM = cfg.bpm;
        STEP_SEC = (60 / BPM) / 4;
        if (this.delayNode && this.ctx) {
          this.delayNode.delayTime.setValueAtTime(STEP_SEC * 3, this.ctx.currentTime);
        }
      }
      if (typeof cfg.volume === 'number') {
        this.volume = cfg.volume;
        this.syncVolume();
      }
      if (Array.isArray(cfg.chords) && cfg.chords.length) CHORDS = cfg.chords;
      if (Array.isArray(cfg.arpPattern) && cfg.arpPattern.length) ARP_PATTERN = cfg.arpPattern;
      if (Array.isArray(cfg.melody) && cfg.melody.length) MELODY = cfg.melody;
    },

    _ensureGraph() {
      if (this.ctx && this.masterGain) return true;
      const ctx = (typeof AudioFX !== 'undefined' && AudioFX.ctx) ? AudioFX.ctx : null;
      if (!ctx) return false;
      this.ctx = ctx;

      this.masterGain = ctx.createGain();
      this.masterGain.gain.setValueAtTime(this._effectiveVolume(), ctx.currentTime);

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(48, ctx.currentTime);

      this.comp = ctx.createDynamicsCompressor();
      this.comp.threshold.setValueAtTime(-16, ctx.currentTime);
      this.comp.knee.setValueAtTime(18, ctx.currentTime);
      this.comp.ratio.setValueAtTime(4, ctx.currentTime);

      // Subtle dotted-8th delay bus for spacious sky-citadel atmosphere
      this.delayNode = ctx.createDelay(1.0);
      this.delayNode.delayTime.setValueAtTime(STEP_SEC * 3, ctx.currentTime);
      this.delayGain = ctx.createGain();
      this.delayGain.gain.setValueAtTime(0.24, ctx.currentTime);
      const delayFilter = ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.setValueAtTime(2200, ctx.currentTime);

      this.delayNode.connect(delayFilter);
      delayFilter.connect(this.delayGain);
      this.delayGain.connect(this.delayNode);
      delayFilter.connect(this.masterGain);

      this.masterGain.connect(hp);
      hp.connect(this.comp);
      this.comp.connect(ctx.destination);
      return true;
    },

    _effectiveVolume() {
      const sfxMuted = (typeof AudioFX !== 'undefined' && AudioFX.muted);
      if (!this.enabled || sfxMuted) return 0.0001;
      return window.inStartMenu ? this.volume * 0.72 : this.volume;
    },

    syncVolume() {
      if (!this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this._effectiveVolume(), now, 0.08);
    },

    setEnabled(on) {
      this.enabled = Boolean(on);
      try { localStorage.setItem('cleave_music', this.enabled ? '1' : '0'); } catch (_) {}
      this.syncVolume();
      if (this.enabled && !this.playing) this.start();
    },

    start() {
      if (this.playing) { this.syncVolume(); return; }
      if (!this._ensureGraph()) return;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.playing = true;
      this.nextNoteTime = this.ctx.currentTime + 0.08;
      this.step = 0;
      this.syncVolume();
      this.timerId = setInterval(() => this._scheduler(), TICK_MS);
    },

    stop() {
      this.playing = false;
      if (this.timerId) {
        clearInterval(this.timerId);
        this.timerId = null;
      }
    },

    _scheduler() {
      if (!this.playing || !this.ctx) return;
      if (document.hidden || this.ctx.state === 'suspended') return;
      while (this.nextNoteTime < this.ctx.currentTime + LOOKAHEAD_SEC) {
        this._scheduleStep(this.step, this.nextNoteTime);
        this.nextNoteTime += STEP_SEC;
        this.step = (this.step + 1) % 128;
      }
    },

    _scheduleStep(step, t) {
      const bar = Math.floor(step / 16);
      const s = step % 16;
      const chord = CHORDS[bar];
      const isChorus = bar >= 4;

      // 1. Warm orchestral pad chord on beat 1 of each bar
      if (s === 0) {
        this._playPad(chord.notes, t, STEP_SEC * 15.5, isChorus ? 0.068 : 0.052);
      }

      // 2. Driving synth bass (8th-note pulse on root, octave bounce in chorus)
      if (s % 2 === 0) {
        const octUp = isChorus && (s === 6 || s === 14);
        this._playBass(mtof(chord.root + (octUp ? 12 : 0)), t, STEP_SEC * 1.6, isChorus ? 0.22 : 0.17);
      }

      // 3. Arpeggiated harp/pluck shimmer
      if (s % 2 === 0 || isChorus) {
        const idx = ARP_PATTERN[s];
        const midi = chord.notes[idx] + (isChorus ? 12 : 0);
        this._playPluck(mtof(midi), t, STEP_SEC * 1.4, isChorus ? 0.075 : 0.052);
      }

      // 4. Heroic lead melody
      const melMidi = MELODY[step];
      if (melMidi !== null && melMidi !== undefined) {
        this._playLead(mtof(melMidi), t, STEP_SEC * 3.1, isChorus ? 0.11 : 0.082);
      }

      // 5. Crisp epic percussion
      if (s === 0 || s === 8 || (isChorus && s === 14)) {
        this._playKick(t, isChorus ? 0.28 : 0.22);
      }
      if (s === 4 || s === 12) {
        this._playSnare(t, isChorus ? 0.14 : 0.10);
      }
      if (s % 2 === 0 || (isChorus && s % 2 === 1)) {
        const open = (s === 6 || s === 14);
        this._playHat(t, open ? 0.042 : 0.025, open ? 0.09 : 0.032);
      }
    },

    _playPad(midis, t, dur, gainVal) {
      const ctx = this.ctx;
      const g = ctx.createGain();
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(620, t);
      flt.frequency.linearRampToValueAtTime(1150, t + dur * 0.45);
      flt.frequency.linearRampToValueAtTime(520, t + dur);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gainVal, t + 0.18);
      g.gain.setValueAtTime(gainVal * 0.85, t + dur - 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      flt.connect(g);
      g.connect(this.masterGain);

      midis.forEach((m, i) => {
        const osc = ctx.createOscillator();
        osc.type = i % 2 === 0 ? 'triangle' : 'sawtooth';
        osc.frequency.setValueAtTime(mtof(m), t);
        osc.detune.setValueAtTime((i - 1.5) * 6, t);
        osc.connect(flt);
        osc.start(t);
        osc.stop(t + dur + 0.05);
      });
    },

    _playBass(freq, t, dur, gainVal) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const flt = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      sub.type = 'sine';
      sub.frequency.setValueAtTime(freq * 0.5, t);

      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(480, t);
      flt.frequency.exponentialRampToValueAtTime(140, t + dur);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gainVal, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(flt);
      sub.connect(flt);
      flt.connect(g);
      g.connect(this.masterGain);

      osc.start(t);
      sub.start(t);
      osc.stop(t + dur + 0.04);
      sub.stop(t + dur + 0.04);
    },

    _playPluck(freq, t, dur, gainVal) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      const flt = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(2800, t);
      flt.frequency.exponentialRampToValueAtTime(600, t + dur);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gainVal, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(flt);
      flt.connect(g);
      g.connect(this.masterGain);
      g.connect(this.delayNode);

      osc.start(t);
      osc.stop(t + dur + 0.04);
    },

    _playLead(freq, t, dur, gainVal) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const flt = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 1.003, t);

      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(2200, t);
      flt.frequency.exponentialRampToValueAtTime(900, t + dur);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gainVal, t + 0.025);
      g.gain.setValueAtTime(gainVal * 0.78, t + dur * 0.55);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(flt);
      osc2.connect(flt);
      flt.connect(g);
      g.connect(this.masterGain);
      g.connect(this.delayNode);

      osc.start(t);
      osc2.start(t);
      osc.stop(t + dur + 0.05);
      osc2.stop(t + dur + 0.05);
    },

    _playKick(t, gainVal) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, t);
      osc.frequency.exponentialRampToValueAtTime(38, t + 0.14);

      g.gain.setValueAtTime(gainVal, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.24);
    },

    _playSnare(t, gainVal) {
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1600, t);
      bp.Q.setValueAtTime(0.8, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(gainVal, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(t);
      src.stop(t + 0.16);
    },

    _playHat(t, gainVal, dur) {
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = getNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(6500, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(gainVal, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(hp);
      hp.connect(g);
      g.connect(this.masterGain);
      src.start(t);
      src.stop(t + dur + 0.02);
    }
  };

  try {
    const saved = localStorage.getItem('cleave_music');
    if (saved === '0') window.MusicEngine.enabled = false;
  } catch (_) {}
})();
