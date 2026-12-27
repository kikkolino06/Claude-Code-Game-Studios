// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// The skeleton. A pose is a flat list of numbers (a "spec": where the hips, chest, ankles, hands
// and knees go), so any two poses blend by plain interpolation. solve() turns a spec into the 19
// bone frames the models are skinned to. The goalie's pads and gloves collide with the puck
// through these same bones: what you see is what makes the save.
(function (F) {
  const { M, V, R } = F, LEN = F.DATA ? F.DATA.models.len : { thigh: 0.44, shin: 0.43, upper: 0.30, fore: 0.27, ankle: 0.165, hip_x: 0.10, spine: 0.13, chest: 0.17, neck: 0.215, head: 0.10, shoulder_x: 0.195, shoulder_y: 0.138 };
  const D = Math.PI / 180;
  F.BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'clavL', 'armL', 'foreL', 'handL', 'clavR', 'armR', 'foreR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'];
  const B = {}; F.BONES.forEach((b, i) => (B[b] = i));
  F.B = B;

  // ---- the layout of a spec ----------------------------------------------------------------
  const S = (F.S = {
    P: 0, HY: 3, HP: 4, HR: 5,            // hips: place, yaw, pitch, roll
    CY: 6, CP: 7, CR: 8,                  // chest: yaw, pitch, roll
    AL: 9, FL: 12,                        // left ankle; foot yaw, pitch, flat (1 on its blade, 0 follows the shin)
    AR: 15, FR: 18,
    KL: 21, KR: 24,                       // which way each knee points
    HL: 27, HRT: 30,                      // left and right wrists
    EL: 33, ER: 36,                       // which way each elbow points
    LY: 39, LZ: 42, RY: 45, RZ: 48,       // hands: finger direction and back of the hand
    PL: 51, PR: 54,                       // which way the front of each shin (a goalie's pad) faces
    ST: 57,                               // a goalie's stick: where the heel wants to be
    N: 60,
  });
  /** A spec from named parts; angles in degrees. mirror() makes the other hand's version. */
  F.spec = o => {
    const s = new Float64Array(S.N);
    const put = (i, a, k = 1) => { if (a) for (let j = 0; j < a.length; j++) s[i + j] = a[j] * k; };
    put(S.P, o.hips || [0, 0.86, 0]);
    put(S.HY, o.hipsRot || [0, 14, 0], D);
    put(S.CY, o.chestRot || [0, 26, 0], D);
    put(S.AL, o.ankL || [0.15, 0.165, 0]); put(S.AR, o.ankR || [-0.15, 0.165, 0]);
    s[S.FL] = (o.footL ? o.footL[0] : 8) * D; s[S.FL + 1] = (o.footL ? o.footL[1] : 0) * D; s[S.FL + 2] = o.footL ? o.footL[2] : 1;
    s[S.FR] = (o.footR ? o.footR[0] : -8) * D; s[S.FR + 1] = (o.footR ? o.footR[1] : 0) * D; s[S.FR + 2] = o.footR ? o.footR[2] : 1;
    put(S.KL, o.kneeL || [0.15, 0, 1]); put(S.KR, o.kneeR || [-0.15, 0, 1]);
    put(S.HL, o.handL || [0.32, 0.9, 0.3]); put(S.HRT, o.handR || [-0.32, 0.9, 0.3]);
    put(S.EL, o.elbowL || [0.8, -0.5, -0.5]); put(S.ER, o.elbowR || [-0.8, -0.5, -0.5]);
    put(S.LY, o.fingL || [-0.1, -0.3, 0.9]); put(S.LZ, o.backL || [0.3, 0.9, 0.3]);
    put(S.RY, o.fingR || [0.1, -0.3, 0.9]); put(S.RZ, o.backR || [-0.3, 0.9, 0.3]);
    put(S.PL, o.padL || [0, 0, 1]); put(S.PR, o.padR || [0, 0, 1]);
    put(S.ST, o.heel || [-0.12, 0, 0.5]);
    return s;
  };
  const SWAP = [[S.AL, S.AR], [S.KL, S.KR], [S.HL, S.HRT], [S.EL, S.ER], [S.LY, S.RY], [S.LZ, S.RZ], [S.PL, S.PR]];
  F.mirror = s => {
    const m = new Float64Array(s);
    m[S.P] = -s[S.P]; m[S.ST] = -s[S.ST];
    for (const i of [S.HY, S.HR, S.CY, S.CR]) m[i] = -s[i];
    for (const [a, b] of SWAP) for (let j = 0; j < 3; j++) { const q = j ? 1 : -1; m[a + j] = q * s[b + j]; m[b + j] = q * s[a + j]; }
    m[S.FL] = -s[S.FR]; m[S.FR] = -s[S.FL]; m[S.FL + 1] = s[S.FR + 1]; m[S.FR + 1] = s[S.FL + 1]; m[S.FL + 2] = s[S.FR + 2]; m[S.FR + 2] = s[S.FL + 2];
    return m;
  };
  F.mix = (out, a, b, t) => { for (let i = 0; i < S.N; i++) out[i] = a[i] + (b[i] - a[i]) * t; return out; };
  const g3 = (s, i) => [s[i], s[i + 1], s[i + 2]];
  const s3 = (s, i, v) => { s[i] = v[0]; s[i + 1] = v[1]; s[i + 2] = v[2]; };
  F.g3 = g3; F.s3 = s3;

  // ---- from a spec to bones ------------------------------------------------------------------
  /** Two bones from a to t: the middle joint, bent towards the pole. */
  function limb(a, t, l1, l2, pole) {
    let d = V.sub(t, a), l = V.len(d);
    const max = (l1 + l2) * 0.998, min = Math.abs(l1 - l2) + 0.02;
    d = l > 1e-6 ? V.mul(d, 1 / l) : [0, -1, 0];
    l = M.clamp(l, min, max);
    const c = (l1 * l1 + l * l - l2 * l2) / (2 * l1 * l), h = l1 * Math.sqrt(Math.max(0, 1 - c * c));
    let p = V.mad(pole, d, -V.dot(pole, d));
    if (V.len(p) < 1e-4) p = V.mad([0, 0, 1], d, -d[2]);
    p = V.unit(p);
    const mid = V.add(V.mad(a, d, l1 * c), V.mul(p, h));
    return { mid, end: V.mad(a, d, l) };
  }
  const HANDS = [[1, B.clavL, B.armL, B.foreL, B.handL, S.HL, S.EL, S.LY, S.LZ], [-1, B.clavR, B.armR, B.foreR, B.handR, S.HRT, S.ER, S.RY, S.RZ]];
  const LEGS = [[1, B.thighL, B.shinL, B.footL, S.AL, S.FL, S.KL, S.PL], [-1, B.thighR, B.shinR, B.footR, S.AR, S.FR, S.KR, S.PR]];

  /** Bones of a spec: {o: origins, f: frames}, in the space of root {p: place, f: frame}.
   *  look: {yaw, pitch} of the head in the spec's own space. */
  /** A forearm turns with its hand, about its own length: it takes the larger half of the turn, the wrist the rest. */
  const REST_TURN = 0.782; // how the modelled hands already lie to their forearms
  function pronate(f, h, q) {
    const y = R.y(f), z = R.z(f), x = V.cross(y, z), hy = R.y(h), c = V.dot(hy, y); if (c < -0.94) return f;
    const k = V.cross(hy, y), hz = R.z(h), d = V.dot(k, hz) / (1 + c), kz = V.cross(k, hz), n = V.add(V.add(V.mul(hz, c), kz), V.mul(k, d)); // the hand swung straight on to the forearm
    const a = 0.56 * M.wrap(Math.atan2(V.dot(n, x), V.dot(n, z)) + q * REST_TURN) * M.sat((c + 0.94) / 0.5);
    return R.frame(y, V.add(V.mul(z, Math.cos(a)), V.mul(x, Math.sin(a))));
  }
  F.solve = function (s, root, look, goalie) {
    const o = new Array(19), f = new Array(19);
    const hf = R.mul(R.ry(s[S.HY]), R.mul(R.rx(s[S.HP]), R.rz(s[S.HR])));
    const cf = R.mul(R.ry(s[S.CY]), R.mul(R.rx(s[S.CP]), R.rz(s[S.CR])));
    const my = (s[S.HY] + s[S.CY]) / 2, mp = (s[S.HP] + s[S.CP]) / 2, mr = (s[S.HR] + s[S.CR]) / 2;
    const sf = R.mul(R.ry(my), R.mul(R.rx(mp), R.rz(mr)));
    o[0] = g3(s, S.P); f[0] = hf;
    o[1] = V.add(o[0], R.apply(hf, [0, LEN.spine, 0])); f[1] = sf;
    o[2] = V.add(o[1], R.apply(sf, [0, LEN.chest, 0])); f[2] = cf;
    o[3] = V.add(o[2], R.apply(cf, [0, LEN.neck, 0]));
    // the neck shares the turn between the chest and the head
    const hd = R.mul(R.ry(look.yaw), R.mul(R.rx(look.pitch), R.rz(look.roll || 0)));
    const ny = M.lerp(s[S.CY], s[S.CY] + M.wrap(look.yaw - s[S.CY]), 0.45), np = M.lerp(s[S.CP], look.pitch, 0.5);
    f[3] = R.mul(R.ry(ny), R.mul(R.rx(np), R.rz(s[S.CR] * 0.5)));
    o[4] = V.add(o[3], R.apply(f[3], [0, LEN.head, 0])); f[4] = hd;
    for (const [q, ic, ia, ifo, ih, iw, ie, iy, iz] of HANDS) {
      let sh = V.add(o[2], R.apply(cf, [q * LEN.shoulder_x, LEN.shoulder_y, 0]));
      const w = g3(s, iw), far = V.sub(w, sh), l = V.len(far), over = l - 0.50;
      if (over > 0) sh = V.mad(sh, far, Math.min(0.085, over * 0.55) / l);     // the shoulder goes with a long reach
      o[ic] = V.add(o[2], R.apply(cf, [q * 0.03, 0.135, 0.03]));
      f[ic] = R.frame(V.sub(sh, o[ic]), R.z(cf));
      const a = limb(sh, w, LEN.upper, LEN.fore, g3(s, ie));
      const ua = V.unit(V.sub(a.mid, sh)), fa = V.unit(V.sub(a.end, a.mid)), dt = V.dot(fa, ua);
      const cr = Math.abs(dt) > 0.999 ? R.z(cf) : V.mad(fa, ua, -dt);
      o[ia] = sh; f[ia] = R.frame(ua, cr);
      o[ifo] = a.mid; f[ifo] = R.frame(fa, Math.abs(dt) > 0.999 ? R.z(cf) : V.mad(V.mul(ua, -1), fa, dt));
      o[ih] = a.end; f[ih] = R.frame(g3(s, iy), g3(s, iz)); f[ifo] = pronate(f[ifo], f[ih], q);
    }
    for (const [q, it, is, ift, ia, iff, ik, ip] of LEGS) {
      const hp = V.add(o[0], R.apply(hf, [q * LEN.hip_x, -0.03, 0])), an = g3(s, ia), pole = g3(s, ik);
      const a = limb(hp, an, LEN.thigh, LEN.shin, pole);
      o[it] = hp; f[it] = R.frame(V.sub(a.mid, hp), pole);
      const sd = V.unit(V.sub(a.end, a.mid));
      o[is] = a.mid; f[is] = R.frame(sd, goalie ? g3(s, ip) : pole);
      o[ift] = a.end;
      const flat = s[iff + 2], ff = R.mul(R.ry(s[iff]), R.rx(s[iff + 1]));
      if (flat > 0.98) f[ift] = ff;
      else {                                                                  // off its blade the foot follows the shin
        const up = V.unit(V.lerp(V.mul(sd, -1), R.y(ff), flat)), toe = V.lerp(goalie ? g3(s, ip) : R.z(f[is]), R.z(ff), flat);
        f[ift] = R.frame(up, toe);
      }
    }
    if (root) for (let i = 0; i < 19; i++) { o[i] = V.add(root.p, R.apply(root.f, o[i])); f[i] = R.mul(root.f, f[i]); }
    return { o, f };
  };

  // ---- the stick ---------------------------------------------------------------------------------
  const LIE = 47 * D, GLIE = 58 * D;
  F.STICK = { top: 1.37, low: 0.90, goalieHand: 0.70, reachLow: 0.62 };
  /** The stick's own frame from its heel on the ice and the direction up its shaft. */
  F.stickFrame = (heel, u, lie = LIE) => {
    const hx = -u[0], hz = -u[2], hl = Math.hypot(hx, hz);
    const h = hl > 1e-4 ? [hx / hl, 0, hz / hl] : [0, 0, 1];
    const e = Math.atan2(u[1], hl), d = e - lie, c = Math.cos(d), n = Math.sin(d);
    const X = [h[0] * c, -n, h[2] * c], Y = [h[0] * n, c, h[2] * n], Z = [-h[2], 0, h[0]];
    return { o: [heel[0], heel[1] + Math.max(0, n) * 0.26, heel[2]], f: R.of(X, Y, Z) };
  };
  F.GOALIE_LIE = GLIE;
  /** A hand round the shaft at g. side: +1 left hand. d: down the shaft, towards the blade. */
  function gripHand(g, d, side, from, under) {
    const X = side > 0 ? d : V.mul(d, -1);
    let Y = under || V.sub(g, from);                                          // under: the lower hand's fingers close from below
    Y = V.mad(Y, X, -V.dot(Y, X));
    if (V.len(Y) < 0.02) Y = V.cross(X, [0, 1, 0]);
    Y = V.unit(Y);
    const Z = V.cross(X, Y), f = R.of(X, Y, Z);
    return { w: V.sub(g, R.apply(f, [0, 0.088, -0.036])), Y, Z };
  }

  /** Both hands on the stick for a blade at b (spec space). hand: +1 shoots left. anchor: where the
   *  top hand would like to be. Writes the wrists and hands into the spec; returns the stick. */
  F.holdStick = function (s, b, hand, anchor, oneHand, slide = 0) {
    const L = F.STICK.top;
    let ax = anchor[0], az = anchor[2], y = anchor[1];
    let dh = Math.hypot(ax - b[0], az - b[2]);
    const dy0 = y - b[1];
    // keep the shaft's length: raise or lower the hand first, then slide it towards the blade
    const want = Math.sqrt(Math.max(0, L * L - dy0 * dy0));
    let k = 1;
    if (dh > 1e-4) {
      const yy = b[1] + Math.sqrt(Math.max(0.05, L * L - dh * dh)), ny = M.clamp(yy, y - 0.16, y + 0.20);
      const h2 = Math.sqrt(Math.max(0.01, L * L - (ny - b[1]) * (ny - b[1])));
      y = ny; k = h2 / dh;
    } else { dh = 1e-4; k = want / dh; }
    const T = [b[0] + (ax - b[0]) * k, y, b[2] + (az - b[2]) * k];
    const u = V.unit(V.sub(T, b)), d = V.mul(u, -1);
    const chest = [s[S.P], s[S.P + 1] + 0.42, s[S.P + 2] + 0.12];
    const top = -hand, tw = gripHand(T, d, top, V.add(chest, [top * 0.26, 0.02, -0.05]));
    const put = (side, g) => { s3(s, side > 0 ? S.HL : S.HRT, g.w); s3(s, side > 0 ? S.LY : S.RY, g.Y); s3(s, side > 0 ? S.LZ : S.RZ, g.Z); };
    put(top, tw);
    s3(s, top > 0 ? S.EL : S.ER, [top * 0.75, -0.25, -0.75]);
    if (oneHand < 1) {
      const G = V.mad(b, u, F.STICK.low + slide), lw = gripHand(G, d, hand, null, [-hand * 0.30, -1, -0.10]);
      const iw = hand > 0 ? S.HL : S.HRT, iy = hand > 0 ? S.LY : S.RY, iz = hand > 0 ? S.LZ : S.RZ;
      if (oneHand > 0) {
        s3(s, iw, V.lerp(lw.w, g3(s, iw), oneHand)); s3(s, iy, V.lerp(lw.Y, g3(s, iy), oneHand)); s3(s, iz, V.lerp(lw.Z, g3(s, iz), oneHand));
      } else put(hand, lw);
      s3(s, hand > 0 ? S.EL : S.ER, [hand * 0.8, -0.65, -0.2]);
    }
    return F.stickFrame(b, u);
  };

  // ---- skating ---------------------------------------------------------------------------------------
  /** One leg of the forward stride at phase p (0..1): out and back on the edge, then recover under the body. */
  function stride(p, amp) {
    p -= Math.floor(p);
    if (p < 0.55) {
      const k = p / 0.55, e = k * k * (3 - 2 * k);
      return { x: 0.075 + amp * 0.42 * Math.pow(e, 1.4), z: amp * (0.17 - 0.66 * e), y: 0, yaw: 0.07 + amp * 0.72 * e, load: 1 - e };
    }
    const k = (p - 0.55) / 0.45, e = k * k * (3 - 2 * k);
    return { x: 0.075 + amp * 0.42 * (1 - e), z: amp * (-0.49 + 0.66 * e), y: amp * 0.105 * Math.sin(Math.PI * Math.min(1, k * 1.05)), yaw: 0.07 + amp * 0.72 * (1 - e) * (1 - e), load: e * e };
  }

  /** The spec of a skater from his moving state. v: {speed, long, lat accel ax/az in body axes, phase,
   *  drive 0..1, back 0..1, stop -1..1, cross -1..1, crouch, twist, hand, pump, pitch}. */
  F.skateSpec = function (v, s) {
    const amp = v.drive * (1 - v.back) * (1 - Math.abs(v.stop)), sp = M.sat(v.speed / 9);
    const lx = M.clamp(v.ax / 9.81, -0.85, 0.85), lz = M.clamp(v.az / 9.81, -0.6, 0.45);
    const crouch = 0.05 + 0.06 * v.drive + 0.05 * Math.abs(v.stop) + 0.06 * v.back + 0.10 * Math.min(1, Math.abs(lx)) + (v.crouch || 0);
    const H = 0.94 - crouch, w = Math.sin(v.phase * M.PI2), w2 = Math.sin(v.phase * M.PI2 * 2);
    // hips over the feet, leaning into the turn and against the stop
    const ul = 1 / Math.hypot(lx, 1, lz), up = [lx * ul, ul, lz * ul];
    const sway = -0.055 * amp * w, base = [-lx * 0.34, 0, -lz * 0.30];
    s[S.P] = base[0] + up[0] * H + sway * 0.9;
    s[S.P + 1] = up[1] * H + 0.012 * amp * w2;
    s[S.P + 2] = base[2] + up[2] * H - 0.10 - 0.05 * v.drive + (v.back ? -0.05 : 0);
    const roll = -Math.atan(lx), pit = Math.atan(lz);
    s[S.HY] = -0.11 * amp * w + v.stop * 0.95 + v.twist * 0.35;
    s[S.HP] = (16 + 15 * v.drive * (1 - v.back) - 3 * v.back) * D + pit * 0.6;
    s[S.HR] = roll * 0.9 + 0.07 * amp * w;
    s[S.CY] = 0.10 * amp * w + v.twist + v.stop * 0.30;
    s[S.CP] = (27 + 20 * v.drive * (1 - v.back) - 6 * v.back + 5 * sp) * D + pit * 0.5 + (v.pitch || 0);
    s[S.CR] = roll * 0.72 - 0.05 * amp * w;
    const legs = [[1, S.AL, S.FL, S.KL, v.phase], [-1, S.AR, S.FR, S.KR, v.phase + 0.5]];
    for (const [q, ia, iff, ik, ph] of legs) {
      let g = stride(ph, amp), x = q * g.x, z = g.z, y = g.y, yaw = q * g.yaw, pitch = 0;
      const glide = (1 - amp) * (1 - Math.abs(v.stop));
      x += q * 0.075 * glide; z += q * 0.055 * glide * (v.hand || 1);
      if (v.back > 0.02) {                                   // C-cuts: out and round, blades never leave the ice
        const a = ph * M.PI2, d = v.drive * v.back;
        x += q * d * (0.13 + 0.16 * Math.sin(a)); z += d * 0.17 * Math.cos(a); yaw += -q * d * 0.45 * Math.cos(a) * -1;
      }
      const c = v.cross;                                      // crossovers: the outside foot steps over the inside one
      if (Math.abs(c) > 0.05) {
        const out = Math.sign(c) === -q, k = 0.5 - 0.5 * Math.cos(ph * M.PI2), m = Math.abs(c);
        if (out) { x = M.lerp(x, -q * 0.20, k * m) ; z = M.lerp(z, 0.20, k * m); y = Math.max(y, 0.10 * m * Math.sin(Math.PI * M.sat(k * 1.1)) * (1 - k * 0.6)); }
        else { x = M.lerp(x, -q * 0.24, k * m); z = M.lerp(z, -0.18, k * m); }
        yaw = M.lerp(yaw, c * 0.20, m);
      }
      const st = Math.abs(v.stop);
      if (st > 0.01) {                                        // a hockey stop: blades across the motion, one ahead of the other
        const t = Math.sign(v.stop);
        x = M.lerp(x, q * 0.13 + (q === t ? 0.02 : 0), st); z = M.lerp(z, q === t ? -0.02 : 0.24, st); y *= 1 - st;
        yaw = M.lerp(yaw, t * 1.32, st);
      }
      x += base[0]; z += base[2] + 0.02;
      const tilt = roll * 0.75, a = [x + Math.sin(-tilt) * 0.165, y + 0.165 * Math.cos(tilt), z];
      s3(s, ia, a);
      if (amp > 0.2 && y > 0.02) pitch = 0.35 * amp;
      s[iff] = yaw; s[iff + 1] = pitch; s[iff + 2] = 1;
      s3(s, ik, [q * 0.22 + Math.sin(yaw) * 0.55 + lx * 0.2, 0.05, 1]);
    }
    // free arms: they pump with the stride
    const pump = v.pump || 0;
    for (const [q, ih, ie, iy, iz, sgn] of [[1, S.HL, S.EL, S.LY, S.LZ, -1], [-1, S.HRT, S.ER, S.RY, S.RZ, 1]]) {
      const a = w * sgn * pump * amp, cy = s[S.CY];
      const p = [q * (0.33 + 0.05 * pump) - 0.06 * a * q, 0.20 + 0.10 * Math.abs(a), 0.20 + 0.30 * a];
      s3(s, ih, V.add([s[S.P], s[S.P + 1], s[S.P + 2]], R.apply(R.ry(cy * 0.6), p)));
      s3(s, ie, [q * 0.55, -0.35, -0.8]);
      s3(s, iy, [-q * 0.15, -0.15 + 0.4 * a, 0.95]); s3(s, iz, [q * 0.85, 0.45, 0.1]);
    }
    s3(s, S.PL, [0, 0, 1]); s3(s, S.PR, [0, 0, 1]);
    return s;
  };

  // ---- set pieces for skaters and officials -------------------------------------------------------------
  const P = (F.POSES = {});
  P.belly = F.spec({ hips: [0, 0.17, -0.12], hipsRot: [0, 86, 4], chestRot: [6, 74, 0], ankL: [0.26, 0.11, -0.92], ankR: [-0.20, 0.10, -0.95], footL: [0, 60, 0], footR: [0, 60, 0], kneeL: [0.4, -1, 0.2], kneeR: [-0.4, -1, 0.2], handL: [0.36, 0.08, 0.62], handR: [-0.34, 0.08, 0.72], elbowL: [1, 0.3, -0.2], elbowR: [-1, 0.3, -0.2], fingL: [0.1, 0, 1], backL: [0, 1, 0], fingR: [-0.1, 0, 1], backR: [0, 1, 0] });
  P.back = F.spec({ hips: [0, 0.16, 0.05], hipsRot: [0, -78, -6], chestRot: [-8, -66, 5], ankL: [0.24, 0.34, 0.78], ankR: [-0.22, 0.12, 0.88], footL: [10, -30, 0], footR: [-10, -40, 0], kneeL: [0.3, 1, 0.2], kneeR: [-0.3, 1, 0.1], handL: [0.55, 0.14, -0.25], handR: [-0.52, 0.12, -0.30], elbowL: [0.6, -0.6, -0.3], elbowR: [-0.6, -0.6, -0.3], fingL: [0.7, 0.2, 0], backL: [0, -0.4, -1], fingR: [-0.7, 0.2, 0], backR: [0, -0.4, -1] });
  P.side = F.spec({ hips: [0.02, 0.19, 0], hipsRot: [0, 20, 82], chestRot: [0, 22, 70], ankL: [0.78, 0.26, 0.20], ankR: [0.80, 0.10, -0.18], footL: [40, 0, 0], footR: [30, 0, 0], kneeL: [0, 0.2, 1], kneeR: [0, 0, 1], handL: [-0.30, 0.34, 0.34], handR: [-0.72, 0.08, 0.20], elbowL: [0, 1, -0.3], elbowR: [0, 0.2, -1], fingL: [-0.8, -0.2, 0.5], backL: [0, 0.9, 0.4], fingR: [-1, 0, 0.2], backR: [0, 1, 0] });
  P.kneel = F.spec({ hips: [0, 0.56, -0.05], hipsRot: [0, 22, 0], chestRot: [0, 40, 0], ankL: [0.15, 0.165, 0.32], ankR: [-0.14, 0.12, -0.42], footL: [5, 0, 1], footR: [0, 65, 0.2], kneeL: [0.2, 0.4, 1], kneeR: [-0.1, -0.5, 1], handL: [0.24, 0.62, 0.44], handR: [-0.28, 0.40, 0.44], fingL: [0, -0.8, 0.5], backL: [0.3, 0.5, 0.8], fingR: [0, -0.8, 0.5], backR: [-0.3, 0.5, 0.8] });
  P.fours = F.spec({ hips: [0, 0.50, -0.16], hipsRot: [0, 66, 0], chestRot: [0, 78, 0], ankL: [0.17, 0.11, -0.55], ankR: [-0.15, 0.11, -0.50], footL: [0, 60, 0], footR: [0, 60, 0], kneeL: [0.1, -1, 0.6], kneeR: [-0.1, -1, 0.6], handL: [0.24, 0.09, 0.46], handR: [-0.24, 0.09, 0.50], elbowL: [1, 0.2, -0.6], elbowR: [-1, 0.2, -0.6], fingL: [0, 0, 1], backL: [0, 1, 0], fingR: [0, 0, 1], backR: [0, 1, 0] });
  P.block = F.spec({ hips: [0.10, 0.20, 0], hipsRot: [0, 14, 76], chestRot: [0, 14, 58], ankL: [0.86, 0.14, 0.16], ankR: [0.90, 0.10, -0.06], footL: [50, 0, 0], footR: [50, 0, 0], kneeL: [0, 0.3, 1], kneeR: [0, 0, 1], handL: [-0.10, 0.62, 0.32], handR: [-0.66, 0.10, 0.24], elbowL: [0.2, 1, -0.3], elbowR: [0, 0.2, -1], fingL: [-0.2, 0.8, 0.5], backL: [0, -0.3, -0.9], fingR: [-1, 0, 0.1], backR: [0, 1, 0] });
  P.sit = F.spec({ hips: [0, 0.60, -0.06], hipsRot: [0, 8, 0], chestRot: [0, 20, 0], ankL: [0.17, 0.165, 0.42], ankR: [-0.17, 0.165, 0.42], footL: [10, 0, 1], footR: [-10, 0, 1], kneeL: [0.2, 1, 0.5], kneeR: [-0.2, 1, 0.5], handL: [0.14, 0.84, 0.44], handR: [-0.16, 0.78, 0.42], elbowL: [0.9, -0.4, -0.2], elbowR: [-0.9, -0.4, -0.2], fingL: [-0.8, 0, 0.6], backL: [0.4, 0.7, 0.5], fingR: [0.8, 0, 0.6], backR: [-0.4, 0.7, 0.5] });
  P.cheer = F.spec({ hips: [0, 0.93, 0], hipsRot: [0, -2, 0], chestRot: [0, -10, 0], handL: [0.36, 1.98, 0.10], handR: [-0.40, 1.96, 0.05], elbowL: [1, 0, -0.2], elbowR: [-1, 0, -0.2], fingL: [0.1, 1, 0], backL: [0, 0, -1], fingR: [-0.1, 1, 0], backR: [0, 0, -1] });
  P.stand = F.spec({ hips: [0, 0.98, -0.01], hipsRot: [0, 3, 0], chestRot: [0, 6, 0], ankL: [0.14, 0.165, 0], ankR: [-0.14, 0.165, 0], handL: [0.30, 0.84, 0.14], handR: [-0.30, 0.84, 0.14], elbowL: [0.6, -0.3, -0.8], elbowR: [-0.6, -0.3, -0.8], fingL: [0, -1, 0.2], backL: [1, 0, 0.2], fingR: [0, -1, 0.2], backR: [-1, 0, 0.2] });

  /** What an official's hands say: [left wrist, right wrist, left fingers, right fingers] above the hips. */
  const SIG = {
    arm: () => [null, [-0.26, 1.06, 0.06], null, [0, 1, 0]],                                    // a delayed call
    offside: () => [null, [-0.34, 0.62, 0.52], null, [-0.1, 0.35, 1]],                            // pointing along the line
    icing: () => [[-0.10, 0.42, 0.30], [0.10, 0.46, 0.32], [-1, 0.2, 0], [1, 0.2, 0]],            // arms folded
    washout: t => { const a = Math.min(1, t * 3.2); return [[0.16 + 0.50 * a, 0.50, 0.28 - 0.16 * a], [-0.16 - 0.50 * a, 0.50, 0.28 - 0.16 * a], [1, 0, 0.1], [-1, 0, 0.1]]; },
    goal: () => [null, [-0.10, 0.36, 0.56], null, [0, -0.35, 1]],                                 // pointing at the net
    whistle: () => [null, [-0.05, 0.66, 0.24], null, [0.3, 0.9, 0.1]],
    trip: t => [[0.18, -0.24 + 0.10 * Math.sin(t * 9), 0.28], null, [-0.3, -0.7, 0.5], null],
    hook: t => { const a = 0.10 * Math.sin(t * 9); return [[0.14, 0.24, 0.36 + a], [-0.14, 0.24, 0.36 + a], [0, 0.2, 1], [0, 0.2, 1]]; },
    hold: () => [[0.02, 0.44, 0.34], [-0.05, 0.36, 0.32], [-0.6, 0.6, 0.4], [0.9, 0.1, 0.2]],
    slash: t => [[0.02, 0.30, 0.38], [-0.05, 0.34 + 0.12 * Math.abs(Math.sin(t * 8)), 0.34], [-0.4, 0, 1], [0.9, 0, 0.3]],
    interference: () => [[-0.10, 0.52, 0.28], [0.10, 0.52, 0.30], [-0.5, 0.8, 0], [0.5, 0.8, 0]],
    highstick: () => [[0.02, 0.78, 0.24], [-0.03, 0.66, 0.26], [-0.3, 0.9, 0.2], [0.3, 0.9, 0.2]],
    rough: t => [null, [-0.30 - 0.20 * Math.abs(Math.sin(t * 5)), 0.46, 0.30], null, [-1, 0, 0.2]],
    board: t => [[0.06, 0.40, 0.34], [-0.06 - 0.12 * Math.abs(Math.sin(t * 7)), 0.40, 0.32], [-0.6, 0.6, 0.4], [1, 0, 0]],
    charge: t => [[0.05, 0.42 + 0.07 * Math.sin(t * 9), 0.34 + 0.07 * Math.cos(t * 9)], [-0.05, 0.42 - 0.07 * Math.sin(t * 9), 0.34 - 0.07 * Math.cos(t * 9)], [-1, 0, 0.2], [1, 0, 0.2]],
    crosscheck: t => { const a = 0.12 * Math.abs(Math.sin(t * 6)); return [[0.14, 0.42, 0.28 + a], [-0.14, 0.42, 0.28 + a], [-0.1, 0.2, 1], [0.1, 0.2, 1]]; },
    delay: () => [null, [-0.30, 0.40, 0.42], null, [-0.2, 0.1, 1]],
    head: () => [null, [-0.16, 0.74, 0.14], null, [0.5, 0.6, -0.2]],
    tooMany: () => [[0.05, 0.50, 0.40], [-0.05, 0.50, 0.40], [0, 1, 0.2], [0, 1, 0.2]],
    penaltyShot: () => [[0.05, 0.98, 0.10], [-0.05, 1.0, 0.10], [-0.5, 0.8, 0], [0.5, 0.8, 0]],
    catch: () => [[0.16, 0.34, 0.44], [-0.16, 0.34, 0.44], [0, 0.5, 0.8], [0, 0.5, 0.8]],
    drop: () => [[0.20, 0.20, 0.12], [-0.02, 0.02, 0.62], [0, -0.6, 0.7], [0, -0.8, 0.5]],
  };
  F.signal = (s, name, t, k) => {
    const g = SIG[name];
    if (!g || k <= 0) return;
    const [l, r, fl, fr] = g(t), h = [s[S.P], s[S.P + 1], s[S.P + 2]], y = R.ry(s[S.CY] * 0.5), e = M.ease(k);
    if (l) { s3(s, S.HL, V.lerp(g3(s, S.HL), V.add(h, R.apply(y, l)), e)); s3(s, S.LY, V.lerp(g3(s, S.LY), fl, e)); s3(s, S.LZ, V.lerp(g3(s, S.LZ), [0.4, 0.2, -0.9], e)); s3(s, S.EL, V.lerp(g3(s, S.EL), [0.9, -0.4, -0.1], e)); }
    if (r) { s3(s, S.HRT, V.lerp(g3(s, S.HRT), V.add(h, R.apply(y, r)), e)); s3(s, S.RY, V.lerp(g3(s, S.RY), fr, e)); s3(s, S.RZ, V.lerp(g3(s, S.RZ), [-0.4, 0.2, -0.9], e)); s3(s, S.ER, V.lerp(g3(s, S.ER), [-0.9, -0.4, -0.1], e)); }
  };
})(globalThis.FSH);
