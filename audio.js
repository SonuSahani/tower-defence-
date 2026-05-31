// audio.js — synthesized SFX and procedural music via WebAudio (no external assets)
export class AudioManager {
  constructor(game) {
    this.game = game;
    this.ctx = null;
    this.enabled = true;
    this.musicOn = true;
    this.sfxVol = 0.5;
    this.musicVol = 0.32;
    this.currentTrack = null;
    this._musicTimer = null;
    this._step = 0;
  }

  _ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.enabled = false; return; }
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(this.ctx.destination);
    this.sfxGain = this.ctx.createGain(); this.sfxGain.gain.value = this.sfxVol; this.sfxGain.connect(this.master);
    this.musicGain = this.ctx.createGain(); this.musicGain.gain.value = this.musicVol; this.musicGain.connect(this.master);
  }

  resume() {
    this._ensure();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    if (this.musicOn && this.currentTrack && !this._musicTimer) this._scheduleMusic();
  }

  toggleMute() {
    this.enabled = !this.enabled;
    if (this.master) this.master.gain.value = this.enabled ? 0.9 : 0;
    return this.enabled;
  }
  toggleMusic() {
    this.musicOn = !this.musicOn;
    if (this.musicGain) this.musicGain.gain.value = this.musicOn ? this.musicVol : 0;
    return this.musicOn;
  }

  // ---- one-shot SFX ----
  _tone({ freq = 440, type = 'sine', dur = 0.12, vol = 0.5, slideTo = null, attack = 0.005, decay = null, delay = 0 }) {
    if (!this.enabled || !this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    const peak = vol;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(this.sfxGain);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  _noise({ dur = 0.2, vol = 0.4, filter = 1200, type = 'lowpass', delay = 0 }) {
    if (!this.enabled || !this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = filter;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.sfxGain);
    src.start(t0);
  }

  sfx(name) {
    if (!this.enabled) return;
    this._ensure();
    if (!this.ctx) return;
    switch (name) {
      // towers
      case 'archer': this._tone({ freq: 880, type: 'triangle', dur: 0.08, vol: 0.25, slideTo: 1400 }); break;
      case 'ballista': this._tone({ freq: 300, type: 'sawtooth', dur: 0.14, vol: 0.3, slideTo: 700 }); break;
      case 'cannon': this._noise({ dur: 0.25, vol: 0.5, filter: 600 }); this._tone({ freq: 120, type: 'square', dur: 0.2, vol: 0.4, slideTo: 50 }); break;
      case 'mage': this._tone({ freq: 660, type: 'sine', dur: 0.18, vol: 0.3, slideTo: 990 }); break;
      case 'frost': this._tone({ freq: 1200, type: 'sine', dur: 0.16, vol: 0.25, slideTo: 700 }); break;
      case 'fire': this._noise({ dur: 0.2, vol: 0.35, filter: 900, type: 'bandpass' }); break;
      case 'lightning': this._tone({ freq: 1500, type: 'sawtooth', dur: 0.1, vol: 0.3, slideTo: 400 }); this._noise({ dur: 0.1, vol: 0.2, filter: 3000 }); break;
      case 'barracks': this._tone({ freq: 330, type: 'triangle', dur: 0.12, vol: 0.25 }); break;
      // events
      case 'build': this._tone({ freq: 440, type: 'square', dur: 0.09, vol: 0.3 }); this._tone({ freq: 660, type: 'square', dur: 0.1, vol: 0.3, delay: 0.09 }); break;
      case 'sell': this._tone({ freq: 660, type: 'sine', dur: 0.1, vol: 0.3, slideTo: 330 }); break;
      case 'upgrade': this._tone({ freq: 523, type: 'triangle', dur: 0.1, vol: 0.3 }); this._tone({ freq: 784, type: 'triangle', dur: 0.12, vol: 0.3, delay: 0.1 }); break;
      case 'error': this._tone({ freq: 200, type: 'square', dur: 0.12, vol: 0.3, slideTo: 120 }); break;
      case 'die': this._tone({ freq: 300, type: 'sawtooth', dur: 0.12, vol: 0.22, slideTo: 90 }); break;
      case 'bossDie': this._tone({ freq: 200, type: 'sawtooth', dur: 0.6, vol: 0.45, slideTo: 50 }); this._noise({ dur: 0.5, vol: 0.4, filter: 500 }); break;
      case 'summon': this._tone({ freq: 180, type: 'sine', dur: 0.25, vol: 0.3, slideTo: 360 }); break;
      case 'waveStart': this._tone({ freq: 392, type: 'triangle', dur: 0.18, vol: 0.4 }); this._tone({ freq: 587, type: 'triangle', dur: 0.25, vol: 0.4, delay: 0.16 }); break;
      case 'levelup': [523, 659, 784, 1047].forEach((f, i) => this._tone({ freq: f, type: 'triangle', dur: 0.14, vol: 0.34, delay: i * 0.09 })); break;
      case 'heroDown': this._tone({ freq: 400, type: 'sawtooth', dur: 0.5, vol: 0.4, slideTo: 80 }); break;
      case 'heroAtk': this._tone({ freq: 700, type: 'triangle', dur: 0.07, vol: 0.2, slideTo: 500 }); break;
      case 'ability': this._tone({ freq: 500, type: 'sine', dur: 0.2, vol: 0.4, slideTo: 1000 }); break;
      case 'meteorHit': this._noise({ dur: 0.5, vol: 0.6, filter: 500 }); this._tone({ freq: 90, type: 'square', dur: 0.4, vol: 0.5, slideTo: 40 }); break;
      case 'lifeLost': this._tone({ freq: 320, type: 'square', dur: 0.2, vol: 0.4, slideTo: 160 }); break;
      case 'click': this._tone({ freq: 600, type: 'square', dur: 0.05, vol: 0.2 }); break;
      default: this._tone({ freq: 500, type: 'sine', dur: 0.08, vol: 0.2 });
    }
  }

  // ---- procedural music ----
  playMusic(track) {
    if (track === this.currentTrack) return;
    this.currentTrack = track;
    this._step = 0;
    this._ensure();
    if (!this.ctx) return;
    if (this._musicTimer) { clearInterval(this._musicTimer); this._musicTimer = null; }
    if (this.musicOn) this._scheduleMusic();
  }

  _scheduleMusic() {
    if (!this.ctx) return;
    const tracks = {
      menu:    { scale: [220, 277, 330, 370, 440], tempo: 600, type: 'triangle', bassEvery: 4, vol: 0.5 },
      battle:  { scale: [196, 233, 294, 349, 392], tempo: 360, type: 'sawtooth', bassEvery: 2, vol: 0.4 },
      boss:    { scale: [146, 174, 196, 233, 261], tempo: 300, type: 'square', bassEvery: 1, vol: 0.45 },
      victory: { scale: [392, 494, 587, 659, 784], tempo: 260, type: 'triangle', bassEvery: 2, vol: 0.5 },
      defeat:  { scale: [196, 220, 233, 175, 147], tempo: 700, type: 'sine', bassEvery: 4, vol: 0.45 },
    };
    const cfg = tracks[this.currentTrack] || tracks.menu;
    if (this._musicTimer) clearInterval(this._musicTimer);
    this._musicTimer = setInterval(() => {
      if (!this.musicOn || !this.enabled || !this.ctx) return;
      const s = cfg.scale;
      const note = s[Math.floor(Math.random() * s.length)] * (Math.random() < 0.3 ? 2 : 1);
      this._musicNote(note, cfg.type, cfg.vol);
      if (this._step % cfg.bassEvery === 0) this._musicNote(s[0] / 2, 'sine', cfg.vol * 1.1, 0.5);
      this._step++;
    }, cfg.tempo);
  }

  _musicNote(freq, type, vol, dur = 0.32) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol * 0.25, t0 + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(this.musicGain);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  stopMusic() {
    if (this._musicTimer) { clearInterval(this._musicTimer); this._musicTimer = null; }
    this.currentTrack = null;
  }
}
