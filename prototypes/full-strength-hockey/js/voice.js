// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// Voices, and faces moved by them. A small voice synthesizer (a buzzing source through the
// resonances of a throat and mouth) makes the shouts and the crowd. NVIDIA's Audio2Face-3D listened
// to every shout (tools/audio2face) and its answers move the faces.
(function (F) {
  const { M } = F, RATE = (F.VOICE_RATE = 22050);
  // sounds of speech: resonances F1 F2 F3 in hertz, voice, breath, seconds
  const P = {
    h: [500, 1500, 2500, 0.05, 0.5, 0.06], y: [290, 2250, 2950, 0.8, 0, 0.07], w: [310, 700, 2300, 0.8, 0, 0.08], m: [250, 1050, 2200, 0.45, 0, 0.08], n: [270, 1500, 2500, 0.45, 0, 0.08], g: [280, 1900, 2500, 0.25, 0.15, 0.05], sh: [900, 2300, 3300, 0, 0.55, 0.10], t: [400, 1800, 2900, 0, 0.6, 0.03],
    ay: [560, 1850, 2500, 1, 0.05, 0.16], a: [760, 1250, 2550, 1, 0.05, 0.22], ae: [720, 1750, 2500, 1, 0.05, 0.22], ee: [310, 2250, 3000, 1, 0.02, 0.16], oh: [520, 900, 2450, 1, 0.04, 0.24], oo: [330, 800, 2350, 1, 0.04, 0.24], u: [640, 1190, 2450, 1, 0.03, 0.13], r: [420, 1300, 1700, 0.9, 0, 0.10], ih: [400, 1950, 2600, 1, 0.03, 0.10],
  };
  /** What is shouted on the ice. Pitch in hertz, each sound with an optional stretch. */
  F.WORDS = {
    hey: { p: 235, l: ['h', 'ay*1.3', 'ee*.6'] }, here: { p: 225, l: ['h', 'ee', 'r'] }, yes: { p: 260, l: ['y', 'ae*1.5', 'sh*.6'] }, yeah: { p: 300, l: ['y', 'ae*2.6', 'a*1.6'] }, whoo: { p: 330, l: ['w', 'oo*3.4'] }, go: { p: 240, l: ['g', 'oh*1.2', 'oo*.5'] },
    manon: { p: 215, l: ['m', 'ae', 'n', 'oh', 'n'] }, shoot: { p: 270, l: ['sh', 'oo*1.8', 't'] }, wheel: { p: 230, l: ['w', 'ee*1.3', 'u'] }, ohh: { p: 170, l: ['oh*4', 'oo*1.4'] }, ahh: { p: 210, l: ['a*4.5'] }, ow: { p: 250, l: ['a*1.4', 'oo*.7'] }, screen: { p: 220, l: ['sh*.8', 'r', 'ee*1.5', 'n'] },
  };
  /** Say a word: one recording as plain numbers. o: pitch, tract (0.9 big man .. 1.12 small), rough, stretch, fall */
  F.speak = function (word, o = {}) {
    const w = F.WORDS[word], r = o.rand || F.stream(word.length * 77 + 5), tract = o.tract || 1, f0 = w.p * (o.pitch || 1), str = o.stretch || 1, seq = w.l.map(s => { const [k, x] = s.split('*'); return { q: P[k], d: P[k][5] * (x ? +x : 1) * str }; }), len = seq.reduce((s, q) => s + q.d, 0), N = Math.floor((len + 0.10) * RATE), out = new Float32Array(N);
    const y = [[0, 0], [0, 0], [0, 0], [0, 0]], bw = [90, 110, 170, 260]; let ph = r(), c = seq[0].q.slice(), i = 0, t0 = 0, jit = 0, lp = 0;
    for (let n = 0; n < N; n++) {
      const t = n / RATE; while (i < seq.length - 1 && t > t0 + seq[i].d) t0 += seq[i++].d;
      const q = seq[i].q; if (n % 8 === 0) { const k = 0.022; for (let j = 0; j < 5; j++) c[j] += (q[j] - c[j]) * k; jit += (r() - 0.5) * 0.012 - jit * 0.02; }
      const u = t / len, env = M.sat(t / 0.02) * M.sat((len + 0.09 - t) / 0.10), hz = f0 * (1 + 0.13 * Math.sin(Math.min(1, u) * 2.6) - (o.fall || 0.10) * u + jit + 0.012 * Math.sin(t * 36)); ph += hz / RATE; ph -= Math.floor(ph);
      const buzz = (ph < 0.42 ? Math.sin(ph / 0.42 * 3.1416) * 1.25 - 0.55 : -0.55 + (ph - 0.42) * 0.5) * c[3], src = buzz * (1 + (o.rough || 0.25) * (r() - 0.5)) + (r() - 0.5) * 2 * c[4] * 0.6, ex = src - lp * 0.86; lp = src; let s = 0;
      for (let j = 0; j < 4; j++) { const f = (j < 3 ? c[j] : 3600) / tract, R = Math.exp(-3.1416 * bw[j] / RATE), cs = 2 * R * Math.cos(6.28319 * f / RATE), v = ex * (1 - R) + cs * y[j][0] - R * R * y[j][1]; y[j][1] = y[j][0]; y[j][0] = v; s += v * [1, 0.72, 0.42, 0.22][j]; }
      out[n] = Math.tanh(s * 2.6) * env;
    }
    return out;
  };
  /** One of the three voices saying a word: the recordings that Audio2Face heard. */
  F.recording = (word, v) => F.speak(word, { pitch: [0.86, 1, 1.16][v], tract: [0.92, 1, 1.06][v], rand: F.stream(v * 7 + word.length) });
  /** What NVIDIA's Audio2Face made of a recording (assets/lips.js): at(t) gives the five old shapes and the eleven new ones. */
  F.lips = function (id) {
    const D = F.DATA && F.DATA.lips, w = D && D.words[id]; if (!w) return null;
    const N = D.had.length + D.names.length, s = atob(w.d), at = (i, c) => (i < 0 || i >= w.n ? 0 : s.charCodeAt(i * N + c) / 255);
    return { length: w.n / D.rate, at: t => { const x = t * D.rate, i = Math.floor(x), k = x - i; return i < 0 || i >= w.n ? null : Array.from({ length: N }, (_, c) => at(i, c) * (1 - k) + at(i + 1, c) * k); } };
  };
  /** The game's own small listener, for a recording Audio2Face has not heard. What a face does while it makes a sound: {jaw, wide, brow} a sixtieth of a second apart, from the recording alone. */
  F.faceFromSound = function (x, rate = RATE) {
    const hop = Math.round(rate / 60), n = Math.max(1, Math.floor(x.length / hop)), jaw = [], wide = [], brow = []; let top = 1e-4; const A = [[210, 400], [580, 900], [800, 1250], [1800, 2700]]; // closed, open, back and front of the mouth
    const band = A.map(([a, b]) => { const f = Math.sqrt(a * b), R = Math.exp(-3.1416 * (b - a) / rate); return { c: 2 * R * Math.cos(6.28319 * f / rate), r: R * R, g: 1 - R * R, y1: 0, y2: 0, z1: 0, z2: 0, x1: 0, x2: 0, w1: 0, w2: 0, e: 0 }; });
    const E = []; for (let k = 0; k < n; k++) { let e = 0; for (const b of band) b.e = 0; for (let j = k * hop; j < (k + 1) * hop && j < x.length; j++) { const v = x[j]; e += v * v; for (const b of band) { const y = (v - b.x2) * b.g * 0.5 + b.c * b.y1 - b.r * b.y2; b.x2 = b.x1; b.x1 = v; b.y2 = b.y1; b.y1 = y; const z = (y - b.w2) * b.g * 0.5 + b.c * b.z1 - b.r * b.z2; b.w2 = b.w1; b.w1 = y; b.z2 = b.z1; b.z1 = z; b.e += z * z; } } e = Math.sqrt(e / hop); top = Math.max(top, e); E.push([e, band.map(b => Math.sqrt(b.e / hop))]); }
    let j0 = 0, w0 = 0, b0 = 0; for (const [e, [shut, open, back, front]] of E) { const l = Math.pow(M.sat(e / top), 0.6), o = open / (open + shut * 0.85 + 1e-6), f = front * 3 / (front * 3 + back + 1e-6), jw = l * M.sat(0.14 + 1.15 * (o - 0.12)), wd = l * M.sat((f - 0.30) * 1.9) * (1 - 0.5 * o); j0 += (jw - j0) * (jw > j0 ? 0.45 : 0.28); w0 += (wd - w0) * 0.3; b0 += (l * 0.8 - b0) * 0.10; jaw.push(j0); wide.push(w0); brow.push(b0); }
    return { jaw, wide, brow, at: t => { const i = Math.floor(t * 60); return i < 0 || i >= n ? null : [jaw[i], wide[i], brow[i]]; }, length: n / 60 };
  };
})(globalThis.FSH);
