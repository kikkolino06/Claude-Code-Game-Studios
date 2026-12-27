// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// Everything you hear, made from numbers when the page first may play sound: the building and its
// crowd, blades, sticks, puck, posts, whistle, horns, the organ, and the players' voices.
(function (F) {
  const { M, tune } = F, K = F.RINK, P2 = M.PI2;
  const r = F.stream(424242);
  /** Decaying tones and noise knocked together: parts are [hertz, loudness, seconds]. */
  const knock = (sr, len, tones, nz, tau, lpf = 1, drive = 1) => { const n = Math.floor(sr * len), o = new Float32Array(n); let l = 0; for (let i = 0; i < n; i++) { const t = i / sr; let v = 0; for (const [f, a, d] of tones) v += Math.sin(P2 * f * t) * a * Math.exp(-t / d); l += ((r() * 2 - 1) - l) * lpf; v += l * nz * Math.exp(-t / tau); o[i] = Math.tanh(v * drive) * Math.min(1, t * 2500) * Math.min(1, (len - t) * 60); } return o; };
  const MAKE = {
    stick: s => knock(s, 0.16, [[940, 0.4, 0.018], [1730, 0.25, 0.012], [420, 0.3, 0.03]], 0.6, 0.008, 0.7), pass: s => knock(s, 0.14, [[620, 0.35, 0.02], [1100, 0.2, 0.012]], 0.35, 0.010, 0.4),
    slap: s => knock(s, 0.42, [[190, 0.8, 0.05], [760, 0.6, 0.03], [1500, 0.45, 0.016], [95, 0.6, 0.09]], 1.3, 0.022, 0.8, 1.6), wrist: s => knock(s, 0.24, [[540, 0.4, 0.022], [240, 0.3, 0.04]], 0.7, 0.03, 0.45),
    boards: s => knock(s, 0.55, [[88, 0.9, 0.12], [143, 0.7, 0.09], [231, 0.4, 0.06], [410, 0.2, 0.03]], 0.6, 0.035, 0.18, 1.5), glass: s => { const a = knock(s, 0.7, [[372, 0.5, 0.16], [688, 0.45, 0.13], [1130, 0.3, 0.09], [1890, 0.15, 0.05]], 0.7, 0.03, 0.6, 1.2); for (let i = 0; i < a.length; i++) a[i] *= 1 + 0.5 * Math.sin(i / s * P2 * 27) * Math.exp(-i / s * 6); return a; },
    post: s => knock(s, 1.5, [[1180, 0.6, 0.55], [2390, 0.42, 0.38], [3720, 0.25, 0.22], [5340, 0.15, 0.12], [290, 0.3, 0.05]], 0.5, 0.006, 0.9, 1.1), net: s => knock(s, 0.34, [], 0.9, 0.09, 0.22), ice: s => knock(s, 0.12, [[300, 0.3, 0.02]], 0.3, 0.01, 0.3),
    pad: s => knock(s, 0.26, [[125, 0.9, 0.05], [220, 0.4, 0.03]], 0.7, 0.025, 0.16, 1.4), glove: s => knock(s, 0.22, [[260, 0.5, 0.03], [130, 0.4, 0.05]], 1.2, 0.018, 0.5, 1.5), mask: s => knock(s, 0.3, [[540, 0.5, 0.05], [910, 0.4, 0.04], [1460, 0.25, 0.03]], 0.5, 0.012, 0.6, 1.3),
    body: s => knock(s, 0.42, [[62, 1.0, 0.10], [104, 0.7, 0.07]], 0.8, 0.045, 0.12, 1.7), crash: s => { const a = knock(s, 0.95, [[70, 1.1, 0.16], [118, 0.8, 0.12], [205, 0.5, 0.09], [372, 0.35, 0.14], [690, 0.2, 0.12]], 1.0, 0.07, 0.25, 1.8); for (let i = 0; i < a.length; i++) a[i] *= 1 + 0.35 * Math.sin(i / s * P2 * 21) * Math.exp(-i / s * 4); return a; }, fall: s => knock(s, 0.36, [[84, 0.7, 0.08]], 0.6, 0.08, 0.10, 1.3),
    skate: s => { const n = Math.floor(s * 0.19), o = new Float32Array(n); let a = 0, b = 0; for (let i = 0; i < n; i++) { const t = i / n, w = r() * 2 - 1; a += (w - a) * 0.75; b += (a - b) * 0.22; o[i] = (a - b) * Math.sin(Math.PI * Math.pow(t, 0.55)) * (0.7 + 0.3 * Math.sin(i * 0.021)); } return o; }, stop: s => { const n = Math.floor(s * 0.62), o = new Float32Array(n); let a = 0, b = 0; for (let i = 0; i < n; i++) { const t = i / n, w = r() * 2 - 1; a += (w - a) * (0.85 - 0.5 * t); b += (a - b) * 0.10; o[i] = (a - b) * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.5)), 1.4) * (0.65 + 0.35 * r()); } return o; },
    whistle: s => { const n = Math.floor(s * 0.72), o = new Float32Array(n); let p = 0, q = 0; for (let i = 0; i < n; i++) { const t = i / s, tr = Math.sin(P2 * 37 * t), e = Math.min(1, t * 60) * Math.min(1, (0.72 - t) * 22); p += (2780 + 120 * tr) / s; q += (2430 + 90 * tr) / s; o[i] = (Math.sin(P2 * p) * 0.5 + Math.sin(P2 * q) * 0.32 + (r() - 0.5) * 0.28) * (0.72 + 0.28 * tr) * e * 0.7; } return o; },
    horn: s => horn(s, 3.4, [116.5, 146.8, 174.6, 233.1]), buzzer: s => horn(s, 1.25, [174.6, 220, 261.6]),
    puck: s => knock(s, 0.10, [[760, 0.3, 0.012]], 0.4, 0.007, 0.5), clap: s => { const o = new Float32Array(Math.floor(s * 0.3)); for (let k = 0; k < 34; k++) { const at = Math.floor((0.004 + 0.05 * r()) * s), a = 0.25 + r() * 0.5; for (let i = 0; i < s * 0.03 && at + i < o.length; i++) o[at + i] += (r() * 2 - 1) * a * Math.exp(-i / s / 0.006); } let l = 0, h = 0; for (let i = 0; i < o.length; i++) { l += (o[i] - l) * 0.35; h += (l - h) * 0.06; o[i] = Math.tanh((l - h) * 1.3); } return o; },
    confetti: s => knock(s, 0.5, [[90, 0.8, 0.08]], 1.2, 0.09, 0.4, 1.4),
  };
  function horn(s, len, hz) { const n = Math.floor(s * len), o = new Float32Array(n), ph = hz.map(() => [r(), r(), r()]); let l = 0; for (let i = 0; i < n; i++) { const t = i / s, e = Math.min(1, t * 14) * Math.min(1, (len - t) * 7); let v = 0; hz.forEach((f, k) => { for (let j = 0; j < 3; j++) { ph[k][j] += f * (1 + (j - 1) * 0.004) * (1 - 0.02 * Math.exp(-t * 9)) / s; ph[k][j] %= 1; v += ph[k][j] * 2 - 1; } }); v = Math.tanh(v * 0.42); l += (v - l) * 0.24; o[i] = l * e * 0.9; } return o; }

  /** Many people at once. words: what they shout; n voices over len seconds; spread: how raggedly they start. */
  function* choir(words, n, len, spread, pitch, soft) {
    const N = Math.floor(len * F.VOICE_RATE), L = new Float32Array(N), Rr = new Float32Array(N);
    for (let k = 0; k < n; k++) {
      const v = F.speak(words[k % words.length], { pitch: pitch * r.range(0.62, 1.5), tract: r.range(0.88, 1.16), stretch: r.range(1.0, 2.2) * (soft ? 0.8 : 1.6), rough: 0.5, rand: F.stream(k * 31 + n) }), at = Math.floor(Math.pow(r(), 1.4) * spread * F.VOICE_RATE), p = r(), g = r.range(0.35, 1) / Math.sqrt(n) * 1.5;
      for (let i = 0; i < v.length; i++) { const j = soft ? (at + i) % N : at + i; if (j >= N) break; L[j] += v[i] * g * (1 - p); Rr[j] += v[i] * g * p; } yield null;
    }
    let a = 0, b = 0, c = 0, d = 0; for (let i = 0; i < N; i++) { const w = r() * 2 - 1, q = r() * 2 - 1; a += (w - a) * 0.09; b += (a - b) * 0.5; c += (q - c) * 0.09; d += (c - d) * 0.5; const u = i / F.VOICE_RATE, e = soft ? 1 : Math.min(1, u * 3) * Math.exp(-Math.max(0, u - len * 0.35) / (len * 0.28)); L[i] = Math.tanh((L[i] * 0.85 + b * (soft ? 0.5 : 1.15)) * e); Rr[i] = Math.tanh((Rr[i] * 0.85 + d * (soft ? 0.5 : 1.15)) * e); if (!soft && i > N - 4000) { L[i] *= (N - i) / 4000; Rr[i] *= (N - i) / 4000; } }
    yield [L, Rr];
  }

  // organ tunes, written for this game: [semitones from A3, beats]; - rests
  const TUNES = [
    { bpm: 132, l: [[3, 0.5], [7, 0.5], [10, 0.5], [15, 1], [10, 0.5], [15, 1.5], [null, 0.5], [17, 0.5], [15, 0.5], [10, 1]] },
    { bpm: 118, l: [[0, 0.5], [0, 0.5], [3, 0.5], [5, 1], [3, 0.5], [7, 0.5], [5, 0.5], [3, 1], [0, 1]] },
    { bpm: 146, l: [[7, 0.5], [8, 0.5], [7, 0.5], [3, 0.5], [7, 1], [12, 0.5], [10, 0.5], [7, 0.5], [3, 0.5], [2, 1], [3, 1.5]] },
    { bpm: 104, l: [[-2, 1], [2, 0.5], [5, 0.5], [10, 1], [9, 0.5], [5, 0.5], [7, 1.5]] },
  ];

  /** The small listener's answer, in the order Audio2Face's comes in. */
  const heard = x => { const f = F.faceFromSound(x); return { length: f.length, at: t => { const m = f.at(t); return m && [m[0], m[1] * 0.7, m[1] * 0.35, 0, m[2] * 0.6]; } }; };

  F.Sound = class {
    constructor() { this.muted = false; this.buf = {}; this.words = {}; this.faces = {}; this.speaking = new Map(); this.jobs = []; this.near = { x: 0, z: 0 }; this.strideAt = new Map(); this.hum = 0; this.t = 0; this.live = 0; }
    /** The first press of a key or button lets a page make sound. */
    start() {
      try {
        if (!this.ac) {
          const A = globalThis.AudioContext || globalThis.webkitAudioContext, ac = (this.ac = globalThis.GAME_AUDIO || new A()); this.out = ac.createGain(); this.out.connect(ac.destination); this.volume();
          this.ice = ac.createGain(); this.crowd = ac.createGain(); this.music = ac.createGain(); for (const g of [this.ice, this.crowd, this.music]) g.connect(this.out);
          if (ac.createConvolver && ac.createBuffer) { const s = ac.sampleRate || 44100, n = Math.floor(s * 1.7), b = ac.createBuffer(2, n, s); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { const t = i / s; l += ((r() * 2 - 1) - l) * (0.5 - 0.4 * t / 1.7); d[i] = l * Math.exp(-t * 3.6) * (t < 0.012 ? t / 0.012 : 1); } } this.room = ac.createConvolver(); this.room.buffer = b; const g = ac.createGain(); g.gain.value = 0.55; this.room.connect(g); g.connect(this.out); this.music.connect(this.room); }
          this.mix(); this.jobs = this.plan();
        }
        if (this.ac.state === 'suspended' && this.ac.resume) { const q = this.ac.resume(); if (q && q.catch) q.catch(() => {}); }
      } catch (e) { this.ac = null; this.dead = true; }
    }
    volume() { if (this.out) this.out.gain.value = this.muted ? 0 : tune.volume; }
    mute(on) { this.muted = on; this.volume(); }
    mix() { if (!this.ice) return; this.ice.gain.value = tune.iceVolume; this.crowd.gain.value = tune.crowdVolume; this.music.gain.value = tune.musicVolume * 0.5; this.volume(); }
    /** Work done a little at a time, so that starting the sound never stops the picture. */
    *plan() {
      const s = 44100; for (const k of ['stick', 'pass', 'boards', 'skate', 'whistle', 'wrist', 'pad', 'puck', 'slap', 'body', 'crash', 'post', 'glass', 'glove', 'net', 'ice', 'mask', 'fall', 'stop', 'clap', 'horn', 'buzzer', 'confetti']) { this.buf[k] = this.keep([MAKE[k](s)], s); yield; }
      for (const w in F.WORDS) { for (let v = 0; v < 3; v++) { const x = F.recording(w, v), id = w + v; this.words[id] = this.keep([x], F.VOICE_RATE); this.faces[id] = F.lips(id) || heard(x); yield; } }
      const make = function* (me, name, ...a) { for (const q of choir(...a)) { if (q) me.buf[name] = me.keep(q, F.VOICE_RATE); yield; } };
      yield* make(this, 'hum', ['ahh', 'hey', 'go', 'wheel', 'here', 'yes'], 46, 7, 7, 0.62, true); this.loop(); yield* make(this, 'cheer', ['yeah', 'whoo', 'ahh', 'yeah', 'yes'], 64, 6.5, 1.1, 0.95, false); yield* make(this, 'ooh', ['ohh'], 44, 2.6, 0.28, 0.95, false); yield* make(this, 'aah', ['ahh', 'ohh'], 40, 2.2, 0.35, 0.9, false);
    }
    keep(ch, rate) { const b = this.ac.createBuffer(ch.length, ch[0].length, rate); ch.forEach((c, i) => b.getChannelData(i).set(c)); return b; }
    loop() { const a = this.ac, s = a.createBufferSource(); s.buffer = this.buf.hum; s.loop = true; this.bed = a.createGain(); this.bed.gain.value = 0; s.connect(this.bed); this.bed.connect(this.crowd); s.start(); }
    /** One sound. at: {x, z} on the ice, v: loudness, rate: pitch, into: a bus */
    play(name, v = 1, at = null, rate = 1, into = null, send = 0.25) {
      const a = this.ac, b = this.buf[name] || this.words[name]; if (!a || !b || this.muted || this.live > 40) return null;
      try {
        const s = a.createBufferSource(), g = a.createGain(); s.buffer = b; if (s.playbackRate) s.playbackRate.value = rate; let k = v, pan = 0; if (at) { const dx = at.x - this.near.x, dz = at.z - this.near.z, d = Math.hypot(dx, dz); k *= 1 / (1 + Math.pow(d / 13, 2)); pan = M.clamp(dx / 22 * (this.flip || 1), -0.8, 0.8); } if (k < 0.012) return null; g.gain.value = k; s.connect(g); let e = g; if (a.createStereoPanner && pan) { const p = a.createStereoPanner(); p.pan.value = pan; g.connect(p); e = p; } e.connect(into || this.ice); if (this.room && send) { const w = a.createGain(); w.gain.value = send; e.connect(w); w.connect(this.room); }
        this.live++; s.onended = () => { this.live--; }; s.start(); return s;
      } catch (e) { return null; }
    }
    /** A player shouts; his face moves with the recording until it ends. */
    shout(p, word, v = 0.5) { if (!p || (this.speaking.has(p.key) && this.t < this.speaking.get(p.key).end)) return; const id = word + ((p.info ? p.info.num : 1) % 3), f = this.faces[id] || (this.faces[id] = F.lips(id) || heard(F.recording(word, +id.slice(-1)))); this.speaking.set(p.key, { t: this.t, f, end: this.t + f.length }); this.play(id, v, p, 1, null, 0.4); }
    /** Lets the sound move a drawn figure's face. */
    lips(q) { const s = this.speaking.get(q.key); if (!s) return; const m = s.f.at(this.t - s.t); if (!m) { this.speaking.delete(q.key); return; } const f = q.face; f[2] = Math.max(f[2] * 0.3, m[0]); f[3] = Math.max(f[3] * 0.5, m[1]); f[4] = Math.max(f[4] * 0.4, m[2]); f[5] = Math.max(f[5] * 0.5, m[3]); f[6] = Math.max(f[6], m[4]); q.lips = m.slice(5); }
    /** An organ tune over the loudspeakers. */
    organ(i) {
      const a = this.ac; if (!a || this.muted || this.tuneUntil > this.t || !a.createOscillator) return; const T = TUNES[i % TUNES.length], b = 60 / T.bpm; let t = a.currentTime + 0.05;
      try { for (const [n, d] of T.l) { if (n !== null) for (const [m, v] of [[1, 0.30], [2, 0.20], [3, 0.09], [4, 0.10], [0.5, 0.16], [1.498, 0.10]]) { const o = a.createOscillator(), g = a.createGain(); o.type = 'sine'; o.frequency.value = 220 * Math.pow(2, n / 12) * m; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.34, t + 0.014); g.gain.setValueAtTime(v * 0.34, t + d * b * 0.86); g.gain.linearRampToValueAtTime(0, t + d * b * 0.98); o.connect(g); g.connect(this.music); o.start(t); o.stop(t + d * b); } t += d * b; } } catch (e) { /* silence is fine */ }
      this.tuneUntil = this.t + (t - a.currentTime) + 0.6;
    }
    claps(n = 4, gap = 0.42) { this.clapLeft = n; this.clapGap = gap; this.clapAt = this.t; }
    /** What the match put into fx since the last frame. */
    hear(e, W) {
      const at = e.x === undefined ? null : e, k = e.k === undefined ? 0.6 : e.k, rr = 0.94 + 0.12 * r();
      switch (e.type) {
        case 'stick': this.play('stick', 0.16 + 0.38 * k, at, rr); break; case 'pass': this.play('pass', 0.42, at, rr); break; case 'shot': this.play(e.kind === 'slap' || e.kind === 'one' ? 'slap' : 'wrist', e.kind === 'slap' || e.kind === 'one' ? 1 : 0.7, at, rr); break;
        case 'boards': this.play('boards', 0.15 + 0.75 * k, at, rr); break; case 'glass': this.play('glass', 0.2 + 0.7 * k, at, rr); break; case 'post': this.play('post', 0.5 + 0.6 * k, at, rr); this.play('ooh', 0.7, null, 1, this.crowd, 0.1); break; case 'mesh': this.play('net', 0.5 * k + 0.2, at, rr); break; case 'ice': this.play('ice', 0.25 * k, at, rr); break;
        case 'pad': this.play('pad', 0.3 + 0.5 * k, at, rr); break; case 'mask': this.play('mask', 0.7, at, rr); break; case 'glove': this.play('glove', 0.9, at, rr); break; case 'whiff': this.play('ice', 0.2, at, 1.3); break; case 'slide': this.play('stop', 0.22, at, 0.8); break; case 'fall': this.play('fall', 0.7, at, rr); break;
        case 'body': case 'hit': this.play(e.wall ? 'crash' : 'body', 0.35 + 0.7 * Math.min(1, (e.hit || e.k * 5 || 2) / 6), at, rr); break; case 'bodyboards': this.play('crash', 0.3 + 0.6 * k, at, rr); break;
        case 'whistle': this.play('whistle', 0.5, null, rr, null, 0.5); break; case 'horn': this.play('buzzer', 0.85, null, 1, null, 0.4); break; case 'drop': this.play('puck', 0.35, at); break;
        case 'save': if (e.team === 0) this.play(e.k > 0.7 ? 'cheer' : 'aah', 0.25 + 0.35 * e.k, null, 1.05, this.crowd, 0.1); else this.play('ooh', 0.3 + 0.5 * e.k, null, 1, this.crowd, 0.1); break;
        case 'goal': if (e.team === 0) { this.play('horn', 0.8, null, 1, null, 0.4); this.play('cheer', 1.5, null, 1, this.crowd, 0.1); } else this.play('ooh', 0.7, null, 0.92, this.crowd, 0.1); break; case 'confetti': this.play('confetti', 0.8, null); break;
      }
    }
    /** Once a drawn frame: make a little more of the sound, however many steps the match took. */
    work(ms = 4) { try { const end = performance.now() + ms; for (let n = 0; n < 4 && this.jobs && performance.now() < end; n++) if (this.jobs.next().done) this.jobs = null; } catch (e) { this.jobs = null; } }
    /** Every step: the room's level and blades. */
    update(W, dt, playing) {
      this.t += dt; if (!this.ac) return;
      const k = W.puck, X = Math.abs(k.x), want = !playing ? 0.5 : W.phase === 'play' || W.phase === 'shot' ? 0.32 + 0.55 * M.sat((X - 9) / 15) * (k.owner || H(k) > 5 ? 1 : 0.7) : 0.42; this.hum = M.damp(this.hum, want, 1.4, dt); if (this.bed) this.bed.gain.value = this.hum * 0.75;
      if (this.clapLeft > 0 && this.t >= this.clapAt) { this.play('clap', 0.5 * (this.clapLeft % 4 === 0 ? 1.2 : 1), null, 0.95 + 0.1 * r(), this.crowd, 0.2); this.clapLeft--; this.clapAt = this.t + this.clapGap; }
      if (!playing) return;
      for (const p of W.skaters) { const s = Math.floor(p.phase * 2), w = this.strideAt.get(p); if (w !== s) { this.strideAt.set(p, s); if (w !== undefined && p.drive > 0.25 && Math.hypot(p.vx, p.vz) > 1.2) this.play('skate', 0.05 + 0.16 * p.drive, p, 0.82 + 0.3 * r(), null, 0.08); } const st = Math.abs(p.stop || 0) > 0.5; if (st && !p.wasStop) this.play('stop', 0.34, p, 0.9 + 0.2 * r(), null, 0.12); p.wasStop = st; }
    }
  };
  const H = k => Math.hypot(k.vx, k.vz);
})(globalThis.FSH);
