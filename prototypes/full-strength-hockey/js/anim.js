// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// From what a player is doing to how he looks doing it: pose, grip, head, eyes and face. Every
// step is written into a frame (plain numbers), so the picture can be drawn between two steps
// and the last seconds can be played back from any camera.
(function (F) {
  const { M, V, R, S, B } = F, H = Math.hypot, P = F.POSES;

  // one person in a frame: place and heading, head, eyes, stick, face, then the pose
  const A = (F.A = { X: 0, Z: 1, H: 2, LY: 3, LP: 4, EY: 5, EP: 6, ST: 7, FACE: 19, SIZE: 26, NOSTICK: 27, SPEC: 28, N: 28 + S.N });
  const MAX = 20, KEEP = 60 * 9;

  const v = { speed: 0, ax: 0, az: 0, phase: 0, drive: 0, back: 0, stop: 0, cross: 0, crouch: 0, twist: 0, hand: 1, pump: 0, pitch: 0 };
  const T1 = new Float64Array(S.N), T2 = new Float64Array(S.N);
  const flipped = new Map(); const flip = q => { if (!flipped.has(q)) flipped.set(q, F.mirror(q)); return flipped.get(q); };
  const ARMS = [S.HL, S.HRT, S.EL, S.ER, S.LY, S.LZ, S.RY, S.RZ];

  /** Where the top hand holds the shaft, from a finished pose. */
  function gripOf(s, side) {
    const y = F.g3(s, side > 0 ? S.LY : S.RY), z = F.g3(s, side > 0 ? S.LZ : S.RZ), f = R.frame(y, z);
    return V.add(F.g3(s, side > 0 ? S.HL : S.HRT), R.apply(f, [0, 0.088, -0.036]));
  }

  /** Pose and stick of a skater, in his own space at size 1. */
  function skater(W, p) {
    const s = p.spec || (p.spec = new Float64Array(S.N)), hand = p.hand, size = p.info.size || 1;
    v.speed = H(p.vx, p.vz); v.ax = p.ax; v.az = p.az; v.phase = p.phase; v.drive = p.drive; v.back = p.back; v.stop = p.stop; v.cross = p.cross; v.crouch = p.crouch; v.twist = p.twist; v.hand = hand; v.pump = p.pump; v.pitch = p.pitch;
    const ache = (p.ache = M.toward(p.ache || 0, p.hurt && !p.down ? 1 : 0, 0.03)); if (ache > 0) { v.crouch += 0.05 * ache; v.pitch += 0.40 * ache; v.drive *= 1 - 0.65 * ache; v.pump = 0; } // bent over, hardly pushing
    F.skateSpec(v, s);
    // the blade first, then the hands that hold it there
    const b = [p.bs * hand / size, p.by / size, p.bf / size], cy = s[S.CY], up = M.sat(p.by / 1.1);
    const an = V.add([s[S.P], s[S.P + 1], s[S.P + 2]], R.apply(R.ry(cy * 0.75), [-hand * (0.21 - 0.10 * up) + b[0] * 0.10, 0.19 + 0.10 * up, 0.35 + 0.08 * up - 0.05 * p.one]));
    const dx = b[0] - an[0], dz = b[2] - an[2], dl = H(dx, dz) || 1, heel = [b[0] - dx / dl * 0.12, b[1], b[2] - dz / dl * 0.12];
    const low = p.act && p.act.k === 'shot' ? -0.16 * (p.act.kind === 'slap' || p.act.kind === 'one' ? 1 : 0.6) : p.one > 0.5 ? 0.12 : 0;
    let st = F.holdStick(s, heel, hand, an, M.ease((p.one - 0.45) / 0.4), low);
    // falls, blocks and arms in the air are blended over the skating
    let w = 0, c = M.ease(p.cheer || 0);
    if (p.down) {
      const q = p.down, pose = q.pose === 'side' && q.dir > 0 ? flip(P.side) : P[q.pose], rise = q.rise || 0;
      T1.set(s);
      if (rise <= 0) { F.mix(s, T1, pose, M.ease(q.k)); if (q.hurt) { const g = M.ease((q.t - q.stay * 0.5) / 1.3); if (g > 0 && q.pose !== 'fours') { T1.set(s); F.mix(s, T1, P.fours, g); } s[S.CP] += (0.05 + 0.10 * g) + 0.035 * Math.sin(q.t * 2.6); s[S.CY] += 0.05 * Math.sin(q.t * 1.9); } }
      else if (rise < 0.38) F.mix(s, q.hurt ? P.fours : pose, P.fours, M.ease(rise / 0.38)); else if (rise < 0.70) F.mix(s, P.fours, P.kneel, M.ease((rise - 0.38) / 0.32)); else F.mix(s, P.kneel, T1, M.ease((rise - 0.70) / 0.30));
      w = rise > 0.7 ? 1 - M.ease((rise - 0.7) / 0.3) : M.ease(q.k);
    } else if (p.act && p.act.k === 'block') { T1.set(s); w = p.act.k2; F.mix(s, T1, P.block, w); }
    if (c > 0 && !p.down) {
      for (const i of ARMS) for (let j = 0; j < 3; j++) s[i + j] = M.lerp(s[i + j], P.cheer[i + j] + (i === S.HL || i === S.HRT ? (j === 1 ? s[S.P + 1] - 0.93 + 0.05 * Math.sin(W.t * 9 + p.id) : 0) : 0), c);
      s[S.CP] = M.lerp(s[S.CP], -0.08, c * 0.8);
    }
    if (w > 0 || c > 0) { // the stick stays in his top hand
      const g = gripOf(s, -hand), L = F.STICK.top;
      const d0 = V.sub(heel, g), run = Math.sqrt(Math.max(0.04, L * L - g[1] * g[1])), hl = H(d0[0], d0[2]) || 1, ice = [g[0] + d0[0] / hl * run, Math.max(0, g[1] - L), g[2] + d0[2] / hl * run];
      let to = V.lerp(st.o, ice, Math.max(w, 0.001)); if (c > 0) to = V.lerp(to, V.add(g, [-hand * 0.35, L * 0.9, 0.25]), c);
      const u = V.unit(V.sub(g, to)); st = F.stickFrame(V.mad(g, u, -L), u);
    }
    p.limp = w;
    return st;
  }

  function official(W, o) {
    const s = o.spec || (o.spec = new Float64Array(S.N)), g = o.sig;
    v.speed = H(o.vx, o.vz); v.ax = o.ax * 0.5; v.az = o.az * 0.5; v.phase = o.phase; v.drive = o.drive * 0.8; v.back = o.back; v.stop = o.stop; v.cross = o.cross; v.twist = 0; v.hand = 1; v.pump = 0.8 * o.drive; v.pitch = -0.12; v.crouch = -0.03;
    const drops = W.dropper === o && (W.phase === 'setup' || W.phase === 'set' || W.phase === 'draw');
    o.dropK = M.toward(o.dropK || 0, drops ? 1 : 0, 0.05); if (o.dropK > 0) { v.crouch += 0.16 * o.dropK; v.pitch += 0.50 * o.dropK; }
    F.skateSpec(v, s);
    if (o.dropK > 0) F.signal(s, 'drop', 0, W.phase === 'draw' ? 0.5 : o.dropK);
    if (g) F.signal(s, g.name, g.t, g.k);
  }

  /** Eyes jump to what matters; the head follows as fast as a neck can. */
  function gaze(p, y, dt) {
    const h = p.head, dx = h.tx - p.x, dz = h.tz - p.z, d = Math.max(0.5, H(dx, dz)), e = p.eyes || (p.eyes = { y: 0, p: 0 });
    const ty = M.clamp(M.wrap(Math.atan2(dx, dz) - h.yaw), -0.62, 0.62), tp = M.clamp(Math.atan2(y - (h.ty || 0), d) - h.pitch, -0.40, 0.42);
    e.y = M.toward(e.y, ty, 14 * dt); e.p = M.toward(e.p, tp, 10 * dt);
  }

  /** blinks, breath, effort and joy: [blinkL, blinkR, open, smile, grit, brow, raise] */
  function face(W, p, out, at) {
    const id = p.id || p.idx || 1, per = 2.9 + (id % 5) * 0.63, q = (W.t + id * 1.37) % per, b = q < 0.16 ? 1 - Math.abs(q - 0.08) / 0.08 : 0, a = p.act, c = p.cheer || 0;
    const tired = p.legs !== undefined ? 1 - p.legs : 0.3, shock = p.shock > W.t ? 1 : 0;
    out[at] = out[at + 1] = Math.max(b, p.down && p.down.t < 0.3 ? 1 : 0);
    out[at + 2] = M.sat(0.10 + 0.40 * tired * (0.5 + 0.5 * Math.sin(W.t * 5.2 + id)) + 0.75 * c + 0.5 * shock);
    out[at + 3] = 0.85 * c; out[at + 4] = c > 0 ? 0 : M.sat((a && (a.k === 'shot' || a.k === 'check') ? 0.8 : 0) + (p.stagger > 0 ? 0.8 : 0));
    if (p.hurt) { const k = 0.5 + 0.5 * Math.sin(W.t * 1.7 + id); out[at] = out[at + 1] = Math.max(out[at], 0.45 + 0.5 * k); out[at + 2] = 0.22 * k; out[at + 3] = 0; out[at + 4] = 0.9; out[at + 5] = 1; out[at + 6] = 0; return; }
    out[at + 5] = c > 0 ? 0 : p.goalie ? 0.35 : 0.25 + (a ? 0.4 : 0); out[at + 6] = Math.max(0.55 * c, shock);
  }

  function put(f, i, W, p, kind, st, spec, dt) {
    const o = i * A.N, d = f.data; f.key[i] = p.key; f.kind[i] = kind; f.who[i] = p;
    d[o] = p.x; d[o + 1] = p.z; d[o + 2] = p.h;
    const limp = p.limp || 0; d[o + A.LY] = M.wrap(p.head.yaw - p.h) * (1 - 0.6 * limp); d[o + A.LP] = limp > 0 && p.down ? M.lerp(p.head.pitch, p.down.pose === 'belly' ? 1.0 : p.down.pose === 'back' ? -0.9 : 0.2, limp) : p.head.pitch;
    gaze(p, 1.55, dt); d[o + A.EY] = p.eyes.y; d[o + A.EP] = p.eyes.p;
    if (st) { for (let j = 0; j < 3; j++) d[o + A.ST + j] = st.o[j]; for (let j = 0; j < 9; j++) d[o + A.ST + 3 + j] = st.f[j]; }
    face(W, p, d, o + A.FACE); d[o + A.SIZE] = p.goalie ? 1 : p.info.size || 1; d[o + A.NOSTICK] = st ? 0 : 1;
    d.set(spec, o + A.SPEC);
  }

  const frame = () => ({ n: 0, t: 0, cut: 0, key: new Int32Array(MAX), kind: new Int8Array(MAX), who: new Array(MAX).fill(null), data: new Float32Array(MAX * A.N), puck: new Float32Array(8), nets: new Float32Array(8) });

  /** The film of the match: the newest frame, the one before, and the last nine seconds. */
  F.Film = class {
    constructor() { this.roll = Array.from({ length: KEEP }, frame); this.at = -1; this.count = 0; }
    get now() { return this.roll[this.at]; }
    get last() { return this.count > 1 ? this.roll[(this.at + KEEP - 1) % KEEP] : this.now; }
    /** back: how many frames ago. */
    ago(n) { return this.roll[(this.at - Math.min(n, this.count - 1) + KEEP * 2) % KEEP]; }
    shoot(W, dt) {
      this.at = (this.at + 1) % KEEP; this.count = Math.min(KEEP, this.count + 1);
      const f = this.now; let i = 0; f.t = W.t; f.cut = W.cut;
      for (const p of W.skaters) {
        if (i >= MAX) break;
        const st = skater(W, p), rf = R.ry(p.h), z = p.info.size || 1;
        put(f, i++, W, p, 0, { o: V.add([p.x, 0, p.z], R.apply(rf, V.mul(st.o, z))), f: R.mul(rf, st.f) }, p.spec, dt);
      }
      for (const g of W.goalies) if (g && i < MAX && g.stick) put(f, i++, W, g, 1, g.stick, g.hand < 0 ? F.mirror(g.s) : g.s, dt);
      for (const o of W.officials) if (i < MAX) { official(W, o); put(f, i++, W, o, 2, null, o.spec, dt); }
      f.n = i;
      const k = W.puck, q = f.puck; q[0] = k.x; q[1] = k.y; q[2] = k.z; q[3] = k.ang; q[4] = k.y > 0.02 || k.wobble ? 0.10 + (k.wobble || 0) : 0; q[5] = k.held || (k.hand && W.phase !== 'draw') ? 1 : 0; q[6] = H(k.vx, k.vz);
      W.nets.forEach((n, j) => { f.nets[j * 4] = n.off ? n.push[0] : 0; f.nets[j * 4 + 1] = n.off ? n.push[1] : 0; f.nets[j * 4 + 2] = n.a; f.nets[j * 4 + 3] = n.shake; });
      return f;
    }
  };

  const spec = new Float64Array(S.N), st = { o: [0, 0, 0], f: new Array(9) };
  /** One person between two frames: bones, stick, head and face, ready to draw. */
  F.between = function (a, b, i, t) {
    const o = i * A.N, d = b.data; let j = -1;
    if (a !== b && a.cut === b.cut) { if (i < a.n && a.key[i] === b.key[i]) j = i; else for (let q = 0; q < a.n; q++) if (a.key[q] === b.key[i]) { j = q; break; } }
    const e = a.data, oo = j * A.N, mix = j < 0 ? k => d[o + k] : k => e[oo + k] + (d[o + k] - e[oo + k]) * t;
    const h = j < 0 ? d[o + 2] : e[oo + 2] + M.wrap(d[o + 2] - e[oo + 2]) * t, out = { x: mix(0), z: mix(1), h, kind: b.kind[i], who: b.who[i], key: b.key[i], size: d[o + A.SIZE], noStick: d[o + A.NOSTICK] > 0, eye: [mix(A.EY), mix(A.EP)], face: [], look: { yaw: j < 0 ? d[o + A.LY] : e[oo + A.LY] + M.wrap(d[o + A.LY] - e[oo + A.LY]) * t, pitch: mix(A.LP) } };
    for (let k = 0; k < S.N; k++) spec[k] = mix(A.SPEC + k);
    for (let k = 0; k < 7; k++) out.face.push(mix(A.FACE + k));
    out.root = { p: [out.x, 0, out.z], f: R.ry(h) };
    out.bones = F.solve(spec, out.root, out.look, out.kind === 1);
    if (!out.noStick) { for (let k = 0; k < 3; k++) st.o[k] = mix(A.ST + k); for (let k = 0; k < 9; k++) st.f[k] = mix(A.ST + 3 + k); out.stick = { o: st.o.slice(), f: st.f.slice() }; }
    return out;
  };

  /** Poses for the bench: sitting, watching the puck, some leaning on the boards. */
  F.benchSpec = (i, t) => { const s = new Float64Array(P.sit), q = Math.sin(t * 0.7 + i * 2.1); s[S.CP] += 0.06 * q; s[S.CY] += 0.10 * Math.sin(t * 0.37 + i); return s; };
})(globalThis.FSH);
