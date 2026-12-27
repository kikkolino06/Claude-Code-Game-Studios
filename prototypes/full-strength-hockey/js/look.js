// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// What things are made of: model geometry and pictures unpacked from assets/, the six crests,
// jerseys, numbers, equipment colours, sticks, and the light of the building they reflect.
(function (F) {
  const T3 = globalThis.THREE, { M, V } = F, L = (F.Look = {});
  const TYPES = { i16: Int16Array, i8: Int8Array, u16: Uint16Array, u8: Uint8Array };

  // ---- unpacking -------------------------------------------------------------------------------
  const bytes = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(i); return a; };
  /** One packed attribute as plain numbers. */
  L.nums = a => { const t = new TYPES[a.t](bytes(a.d).buffer); if (a.s === 1) return t; const f = new Float32Array(t.length); for (let i = 0; i < f.length; i++) f[i] = t[i] * a.s; return f; };
  const attr = a => new T3.BufferAttribute(L.nums(a), a.n);
  const cache = new Map();
  const once = (k, make) => { if (!cache.has(k)) cache.set(k, make()); return cache.get(k); };
  /** A model by its name in FSH.DATA.models. */
  L.geo = name => once('g:' + name, () => {
    const d = F.DATA.models[name], g = new T3.BufferGeometry();
    g.setAttribute('position', attr(d.p)); g.setAttribute('normal', attr(d.n));
    if (d.uv) g.setAttribute('uv', attr(d.uv));
    if (d.si) { g.setAttribute('skinIndex', new T3.BufferAttribute(new Uint16Array(L.nums(d.si)), 4)); g.setAttribute('skinWeight', attr(d.sw)); }
    if (d.part) g.setAttribute('part', new T3.BufferAttribute(new Float32Array(L.nums(d.part)), 1));
    g.setIndex(new T3.BufferAttribute(L.nums(d.i), 1)); g.computeBoundingSphere();
    return g;
  });
  /** Press the folds out of the lower half of a jersey: they were made leaning forward and never open again
   *  when he stands up. Smoothing that keeps the volume; the drawn folds of the normal map stay. */
  function iron(at, w, ix, p, nor, N, turns) {
    const n = at.length, adj = Array.from({ length: n }, () => new Set()), E = new Map(); for (let t = 0; t < ix.length; t += 3) for (let e = 0; e < 3; e++) { const a = w[ix[t + e]], b = w[ix[t + (e + 1) % 3]]; if (a === b) continue; adj[a].add(b); adj[b].add(a); const q = a < b ? a * 65536 + b : b * 65536 + a; E.set(q, (E.get(q) || 0) + 1); }
    const rim = new Map(); for (const [q, c] of E) if (c === 1) { const a = Math.floor(q / 65536), b = q % 65536; for (const [x, y] of [[a, b], [b, a]]) { if (!rim.has(x)) rim.set(x, []); rim.get(x).push(y); } }
    const g = new Float32Array(n).fill(9); let f = [...rim.keys()].filter(q => at[q][1] < 1.02 && at[q][2] < 0.33); for (const q of f) g[q] = 0; while (f.length) { const nx = new Set(); for (const a of f) for (const b of adj[a]) { const l = V.dist(at[a], at[b]); if (g[a] + l < g[b] - 1e-5) { g[b] = g[a] + l; nx.add(b); } } f = [...nx]; }
    const k = Array.from(g, d => M.ease(M.sat((0.40 - d) / 0.16))), nb = at.map((_, q) => rim.get(q) || [...adj[q]]);
    for (let i = 0; i < turns * 2; i++) { const s = i % 2 ? -0.53 : 0.50, to = at.map((c, q) => { if (!k[q] || !nb[q].length) return c; let x = 0, y = 0, z = 0; for (const r of nb[q]) { x += at[r][0]; y += at[r][1]; z += at[r][2]; } const m = nb[q].length, h = s * k[q]; return [c[0] + (x / m - c[0]) * h, c[1] + (y / m - c[1]) * h, c[2] + (z / m - c[2]) * h]; }); for (let q = 0; q < n; q++) at[q] = to[q]; }
    let cz = 0, cn = 0; for (let q = 0; q < n; q++) if (k[q] > 0.9) { cz += at[q][2]; cn++; } cz /= cn || 1; // layers that lie on each other should take the light alike: the way out from the waist
    const nn = at.map(() => [0, 0, 0]); for (let t = 0; t < ix.length; t += 3) { const [a, b, c] = [w[ix[t]], w[ix[t + 1]], w[ix[t + 2]]], q = V.cross(V.sub(at[b], at[a]), V.sub(at[c], at[a])); for (const r of [a, b, c]) nn[r] = V.add(nn[r], q); }
    for (let v = 0; v < N; v++) { const q = w[v]; if (!k[q]) continue; const r = V.unit([at[q][0] * 0.62, 0.06, at[q][2] - cz]), m = V.unit(V.lerp(V.unit(nn[q]), r, 0.88 * k[q])), o = V.unit([0, 1, 2].map(c => nor[v * 3 + c] * (1 - k[q]) + m[c] * k[q])); for (let c = 0; c < 3; c++) { p[v * 3 + c] = at[q][c]; nor[v * 3 + c] = o[c]; } }
  }
  /** Hang the cloth from the armhole: distances run along the garment, not through the air, so that a
   *  raised arm lifts the sleeve and a little of the side, and never drags the hem up after it. */
  function sew(at, w, uv, si, sw, ix, N, chest) {
    const n = at.length, adj = Array.from({ length: n }, () => new Map()), E = new Map();
    for (let t = 0; t < ix.length; t += 3) for (let e = 0; e < 3; e++) { const a = w[ix[t + e]], b = w[ix[t + (e + 1) % 3]]; if (a === b) continue; const l = Math.hypot(at[a][0] - at[b][0], at[a][1] - at[b][1], at[a][2] - at[b][2]), q = a < b ? a * 65536 + b : b * 65536 + a; adj[a].set(b, l); adj[b].set(a, l); E.set(q, (E.get(q) || 0) + 1); }
    const edge = new Set(); for (const [q, c] of E) if (c === 1) { edge.add(Math.floor(q / 65536)); edge.add(q % 65536); }
    const from = pick => { const g = new Float32Array(n).fill(9); let f = [...edge].filter(q => pick(at[q])); for (const q of f) g[q] = 0; while (f.length) { const nx = new Set(); for (const a of f) for (const [b, l] of adj[a]) if (g[a] + l < g[b] - 1e-5) { g[b] = g[a] + l; nx.add(b); } f = [...nx]; } return g; };
    const cuffs = [from(p => p[2] > 0.33 && p[0] > 0.12), from(p => p[2] > 0.33 && p[0] < -0.12)], hem = from(p => p[1] < 1.02 && p[2] < 0.33), collar = from(p => p[1] > 1.28 && Math.abs(p[0]) < 0.15), S = M.ease;
    const span = cuffs.map(c => { let a = 9, b = 9; for (let q = 0; q < n; q++) { a = Math.min(a, c[q] + hem[q]); b = Math.min(b, c[q] + collar[q]); } return [a, b]; });
    // what every point follows: the trunk's share and the arm's share apart, each spread evenly over the cloth so that no fold tears
    const NB = 24, trunk = new Float32Array(n * NB), arms = new Float32Array(n * NB), done = new Uint8Array(n), A = [[6, 7, 8], [10, 11, 12]];
    for (let k = 0; k < N; k++) {
      const q = w[k]; if (done[q]) continue; done[q] = 1; const e = cuffs[0][q] < cuffs[1][q] ? 0 : 1, y = at[q][1]; let a = 0, rest = 0, legs = 0; const leg = {};
      for (let j = 0; j < 4; j++) { const b = si[k * 4 + j], v = sw[k * 4 + j]; if (v <= 0) continue; if (A[e].includes(b)) { arms[q * NB + b] += v; a += v; } else if (b === 13 || b === 16) { leg[b] = v; legs += v; } else if (b < 6 || b === 9) { trunk[q * NB + b] += v; rest += v; } }
      if (a > 1e-3) for (const b of A[e]) arms[q * NB + b] /= a; else arms[q * NB + A[e][0]] = 1;
      const c = S(M.sat((y - 1.10) / 0.16)), h = 1 - S(M.sat((y - 0.88) / 0.16)), own = S(M.sat((rest - 0.30) / 0.60)) * M.sat(0.35 + (y - 0.80) / 0.35); for (let b = 0; b < NB; b++) trunk[q * NB + b] *= rest > 1e-3 ? own / rest : 0; const o = rest > 1e-3 ? 1 - own : 1; trunk[q * NB + 2] += o * c; trunk[q * NB + 1] += o * Math.max(0, 1 - c - h); trunk[q * NB] += o * h; if (legs > 0) { for (let b = 0; b < 13; b++) trunk[q * NB + b] *= 1 - legs; for (const b in leg) trunk[q * NB + +b] = leg[b]; }
    }
    const even = (T, times) => { let from2 = T; for (let i = 0; i < times; i++) { const to = new Float32Array(T.length); for (let q = 0; q < n; q++) { const m = adj[q].size || 1; for (const r of adj[q].keys()) for (let b = 0; b < NB; b++) to[q * NB + b] += from2[r * NB + b]; for (let b = 0; b < NB; b++) to[q * NB + b] = (to[q * NB + b] / m + from2[q * NB + b]) * 0.5; } from2 = to; } return from2; }, tr = even(trunk, n > 1300 ? 20 : 8), ar = even(arms, 3);
    for (let k = 0; k < N; k++) {
      const q = w[k], e = cuffs[0][q] < cuffs[1][q] ? 0 : 1, [under, top] = span[e], hole = M.lerp(under * 0.50, top * 0.80, S(M.sat((hem[q] - under * 0.5) / 0.20))), still = S(M.sat((cuffs[e][q] - 0.26) / 0.10)) * (1 - S(M.sat((Math.abs(at[q][0]) - chest) / 0.09))), want = (1 - S(M.sat((cuffs[e][q] - hole + 0.075) / 0.15))) * (1 - still), l = []; // the breast itself never goes with an arm: the crest lies there
      for (let b = 0; b < NB; b++) { const v = ar[q * NB + b] * want + tr[q * NB + b] * (1 - want); if (v > 1e-4) l.push([b, v]); } l.sort((x, z) => z[1] - x[1]); l.length = Math.min(4, l.length); const sum = l.reduce((x, y) => x + y[1], 0) || 1;
      for (let j = 0; j < 4; j++) { si[k * 4 + j] = l[j] ? l[j][0] : 0; sw[k * 4 + j] = l[j] ? l[j][1] / sum : 0; }
    }
    return { hem, cuffs };
  }
  /** A jersey with, for every vertex, how far it lies from the collar, the hem and the cuff (rim.xyz),
   *  so that stripes run along the garment's own edges; and a dark base layer round the neck (rim.w). */
  L.clothGeo = (kind, lod) => once(`c:${kind}${lod}`, () => {
    const d = F.DATA.models[`${kind}_jersey${lod}`], p = L.nums(d.p), n = L.nums(d.n), uv = L.nums(d.uv), si = L.nums(d.si), sw = L.nums(d.sw), ix = L.nums(d.i), N = p.length / 3;
    const id = new Map(), w = new Uint32Array(N), at = [], E = new Map(), adj = new Map();
    for (let k = 0; k < N; k++) { const q = `${Math.round(p[k * 3] * 2000)},${Math.round(p[k * 3 + 1] * 2000)},${Math.round(p[k * 3 + 2] * 2000)}`; if (!id.has(q)) { id.set(q, at.length); at.push([p[k * 3], p[k * 3 + 1], p[k * 3 + 2]]); } w[k] = id.get(q); }
    iron(at, w, ix, p, n, N, [44, 14, 6][lod]);
    for (let t = 0; t < ix.length; t += 3) for (let e = 0; e < 3; e++) { const a = w[ix[t + e]], b = w[ix[t + (e + 1) % 3]]; if (a !== b) { const q = a < b ? a * 65536 + b : b * 65536 + a; E.set(q, (E.get(q) || 0) + 1); } }
    for (const [q, c] of E) if (c === 1) { const a = Math.floor(q / 65536), b = q % 65536; for (const [x, y] of [[a, b], [b, a]]) { if (!adj.has(x)) adj.set(x, []); adj.get(x).push(y); } }
    const loops = [], seen = new Set();
    for (const s of adj.keys()) { if (seen.has(s)) continue; const st = [s], l = []; seen.add(s); while (st.length) { const q = st.pop(); for (const r of adj.get(q)) { if (q < r) l.push([at[q], at[r]]); if (!seen.has(r)) { seen.add(r); st.push(r); } } } const m = [0, 1, 2].map(c => l.reduce((s, e) => s + e[0][c], 0) / l.length); loops.push({ l, m }); }
    const mid = loops.filter(o => Math.abs(o.m[0]) < 0.15).sort((a, b) => b.m[1] - a.m[1]), collar = mid[0], hem = mid[mid.length - 1];
    const line = new Float32Array(32), HO = F.DATA.models.rest.hips.o; for (let k = 0; k < 32; k++) { const a = (k / 32 - 0.5) * M.PI2; let best = 9; for (const [q] of hem.l) { const e = Math.abs(M.wrap(Math.atan2(q[0] - HO[0], q[2] - HO[2]) - a)); if (e < best) { best = e; line[k] = q[1]; } } } // the height of the hem, all the way round
    const near = (o, x, y, z) => { let best = 9; for (const [a, b] of o.l) { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = M.sat(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz || 1)), e = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t); if (e < best) best = e; } return best; };
    // how far up the sleeve a point lies, measured along the bones of the arm: stripes go straight round it whatever the elbow does
    const J = F.DATA.models.rest, END = kind === 'official' ? 0.262 : 0.194, dot = (b, c, x, y, z) => { const { o, f } = J[b]; return (x - o[0]) * f[c * 3] + (y - o[1]) * f[c * 3 + 1] + (z - o[2]) * f[c * 3 + 2]; };
    const armed = new Float32Array(at.length), si0 = L.nums(d.si), sw0 = L.nums(d.sw); for (let k = 0; k < N; k++) { let s = 0; for (let j = 0; j < 4; j++) if ([6, 7, 10, 11].includes(si0[k * 4 + j])) s += sw0[k * 4 + j]; armed[w[k]] = Math.max(armed[w[k]], s); }
    const along = (q, x, y, z) => {
      const s = cuffs[0][q] < cuffs[1][q] ? 'L' : 'R', far = cuffs[s === 'L' ? 0 : 1][q]; if (far > 0.60 || armed[q] < 0.3) return 0.62; const a = dot('arm' + s, 1, x, y, z), f = dot('fore' + s, 1, x, y, z), u = J['arm' + s].f, v = J['fore' + s].f, o = J['fore' + s].o, low = (x - o[0]) * (u[3] + v[3]) + (y - o[1]) * (u[4] + v[4]) + (z - o[2]) * (u[5] + v[5]) > 0, b = (low ? 'fore' : 'arm') + s;
      return Math.hypot(dot(b, 0, x, y, z), dot(b, 2, x, y, z)) > 0.135 && far > 0.40 ? 0.62 : low ? END - f : END + 0.30 - a;
    };
    // the base layer: rings from the chest up the neck, [height, half width, half depth, centre z, share of the neck bone]
    const RING = [[1.340, 0.112, 0.082, 0.128, 0], [1.372, 0.101, 0.079, 0.138, 0.25], [1.398, 0.094, 0.075, 0.147, 0.6], [1.424, 0.089, 0.072, 0.153, 0.9], [1.441, 0.0865, 0.070, 0.156, 1], [1.4435, 0.082, 0.066, 0.156, 1], [1.430, 0.079, 0.063, 0.155, 1]], SEG = lod ? 14 : 24, extra = lod > 1 ? 0 : RING.length * (SEG + 1), T = N + extra;
    const P = new Float32Array(T * 3), Q = new Float32Array(T * 3), U = new Float32Array(T * 2), SI = new Uint16Array(T * 4), SW = new Float32Array(T * 4), RM = new Float32Array(T * 4), I = [...ix];
    P.set(p); Q.set(n); U.set(uv); const { hem: low, cuffs } = sew(at, w, uv, si, sw, ix, N, kind === 'goalie' ? 0.15 : 0.11); SI.set(si); SW.set(sw);
    for (let k = 0; k < N; k++) { const x = p[k * 3], y = p[k * 3 + 1], z = p[k * 3 + 2], arm = uv[k * 2 + 1] < 0.38; RM[k * 4] = arm ? 1 : near(collar, x, y, z); RM[k * 4 + 1] = arm && low[w[k]] > 0.46 ? 1 : near(hem, x, y, z); RM[k * 4 + 2] = along(w[k], x, y, z); }
    if (extra) RING.forEach(([y, a, b, cz, nk], r) => { for (let j = 0; j <= SEG; j++) { const k = N + r * (SEG + 1) + j, t = j / SEG * M.PI2, c = Math.cos(t), e = Math.sin(t), q = r < 5 ? 1 : -1; P.set([a * c, y, cz + b * e], k * 3); const nl = Math.hypot(c / a, e / b); Q.set([q * c / a / nl, r > 3 && r < 6 ? 0.6 : 0.1, q * e / b / nl], k * 3); U.set([0.5, 0.39], k * 2); SI.set([2, 3, 0, 0], k * 4); SW.set([1 - nk, nk, 0, 0], k * 4); RM.set([1, 1, 1, 1], k * 4); if (r && j) { const u = k, v = k - 1, m = u - SEG - 1, o = v - SEG - 1; I.push(m, o, u, o, v, u); } } });
    // the neck opening is laced over a coloured insert; laces and insert hang on the cloth beside them
    const more = { p: [], n: [], u: [], si: [], sw: [], r: [] };
    if (extra) {
      const front = collar.l.filter(([a, b]) => a[2] > collar.m[2] && b[2] > collar.m[2]), tip = Math.min(...front.map(e => Math.min(e[0][1], e[1][1]))), cross = y => { const o = []; for (const s of [-1, 1]) { let best = null; for (const [a, b] of front) { if ((a[1] - y) * (b[1] - y) > 0 || a[1] === b[1]) continue; const t = (y - a[1]) / (b[1] - a[1]), c = V.lerp(a, b, t); if (c[0] * s > -0.002 && (!best || Math.abs(c[0]) < Math.abs(best[0]))) best = c; } o.push(best); } return o[0] && o[1] ? o : null; };
      const hang = c => { let k = 0, d = 9; for (let i = 0; i < N; i++) { const e = Math.hypot(p[i * 3] - c[0], p[i * 3 + 1] - c[1], p[i * 3 + 2] - c[2]); if (e < d) { d = e; k = i; } } return [Array.from(SI.subarray(k * 4, k * 4 + 4)), Array.from(SW.subarray(k * 4, k * 4 + 4))]; };
      const put = (c, nn, tone, follow) => { const [i, v] = hang(follow || c); more.p.push(...c); more.n.push(...nn); more.u.push(0.5, 0.39); more.si.push(...i); more.sw.push(...v); more.r.push(1, 1, 1, tone); return T + more.p.length / 3 - 1; };
      const rows = []; for (let i = 0; i <= 6; i++) { const c = cross(tip + 0.0012 + i * 0.0085); if (c) rows.push(c); }
      rows.forEach((c, r) => { c.at = []; for (let j = 0; j <= 4; j++) { const q = V.lerp(c[0], c[1], -0.12 + j * 0.31); q[2] -= 0.0055; c.at.push(put(q, [0, 0.35, 0.94], 3)); if (r && j) { const u = c.at[j], v = c.at[j - 1], m = rows[r - 1].at[j], o = rows[r - 1].at[j - 1]; I.push(o, m, u, o, u, v); } } });
      const eye = (c, s) => { const q = c[s > 0 ? 1 : 0]; return [q[0] + s * 0.0105, q[1], q[2] + 0.0018]; }; // a lace leaves the collar through an eyelet
      for (let i = 0; i + 1 < rows.length; i += 1) if (i % 2 === 0) for (const s of [1, -1]) { const a = eye(rows[i], s), b = eye(rows[Math.min(i + 2, rows.length - 1)], -s), W0 = 0.0032, H0 = 0.0011; let was = null; for (let j = 0; j <= 8; j++) { const t = j / 8, c = V.lerp(a, b, t), dir = V.unit(V.sub(b, a)), side = V.unit(V.cross([0, 0.3, 0.95], dir)); c[2] += 0.0042 * Math.sin(Math.PI * t) + (s > 0 ? 0.0012 : 0); const f = V.lerp(a, b, t < 0.5 ? 0 : 1), ring = [[W0, 0], [W0 * 0.6, H0], [-W0 * 0.6, H0], [-W0, 0]].map(([x, z]) => put(V.add(c, V.add(V.mul(side, x), [0, 0, z])), V.unit(V.add(V.mul(side, x / W0 * 0.8), [0, 0.3, 0.8])), 2, f)); if (was) for (let e = 0; e < 3; e++) I.push(was[e], was[e + 1], ring[e + 1], was[e], ring[e + 1], ring[e]); was = ring; } }
    }
    const plus = (arr, l) => { const o = new arr.constructor(arr.length + l.length); o.set(arr); o.set(l, arr.length); return o; };
    const g = new T3.BufferGeometry(), A = (nm, arr, sz) => g.setAttribute(nm, new T3.BufferAttribute(arr, sz)); A('position', plus(P, more.p), 3); A('normal', plus(Q, more.n), 3); A('uv', plus(U, more.u), 2); A('skinIndex', plus(SI, more.si), 4); A('skinWeight', plus(SW, more.sw), 4); A('rim', plus(RM, more.r), 4); g.setIndex(I); g.computeBoundingSphere(); g.userData.hem = line; return g;
  });
  /** Where the crest's picture lies on the chest, as one flat patch: u and v from x and y (least squares), then its centre and reach. */
  L.crestFit = kind => once('crest:' + kind, () => {
    const g = L.clothGeo(kind, 0), p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv, C = [0.25, 0.80], R = 0.118, A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], U = [0, 0, 0], W = [0, 0, 0];
    for (let k = 0; k < p.count; k++) { const u = t.getX(k), v = t.getY(k), d = Math.hypot(u - C[0], v - C[1]); if (v < 0.38 || u > 0.5 || d > R || n.getZ(k) < 0.2) continue; const w = Math.exp(-d * d / (0.06 * 0.06)), q = [p.getX(k), p.getY(k), 1]; for (let i = 0; i < 3; i++) { U[i] += w * q[i] * u; W[i] += w * q[i] * v; for (let j = 0; j < 3; j++) A[i][j] += w * q[i] * q[j]; } }
    const m = new T3.Matrix3().set(...A[0], ...A[1], ...A[2]).invert(), f = b => new T3.Vector3(...b).applyMatrix3(m); return [f(U), f(W), new T3.Vector3(C[0], C[1], R)];
  });
  /** The same model for the other hand: mirrored across z, triangles turned back round. */
  L.flip = name => once('f:' + name, () => {
    const g = L.geo(name).clone(), p = g.attributes.position, n = g.attributes.normal, i = g.index;
    for (let k = 0; k < p.count; k++) { p.setZ(k, -p.getZ(k)); n.setZ(k, -n.getZ(k)); }
    for (let k = 0; k < i.count; k += 3) { const a = i.getX(k); i.setX(k, i.getX(k + 1)); i.setX(k + 1, a); }
    return g;
  });

  // ---- pictures --------------------------------------------------------------------------------------
  const imgs = {};
  /** Load every picture and the type before anything is drawn. */
  L.load = async function (tell) {
    if (F.FONTS && document.fonts) for (const [w, st, d] of F.FONTS) { try { const f = new FontFace('Barlow Condensed', `url(data:font/woff2;base64,${d})`, { weight: String(w), style: st }); await f.load(); document.fonts.add(f); } catch (e) { /* the system's own condensed face does */ } }
    const keys = Object.keys(F.DATA.tex); let n = 0;
    await Promise.all(keys.map(async k => { const i = new Image(); i.src = F.DATA.tex[k]; await i.decode(); imgs[k] = i; tell && tell(++n / keys.length); }));
  };
  L.img = k => imgs[k];
  L.maxAniso = 8;
  L.tex = (src, o = {}) => {
    const t = new T3.Texture(src); if (o.color) t.colorSpace = T3.SRGBColorSpace;
    if (o.repeat) t.wrapS = t.wrapT = T3.RepeatWrapping; t.anisotropy = o.aniso || L.maxAniso; if (o.near) { t.magFilter = t.minFilter = T3.NearestFilter; t.generateMipmaps = false; }
    t.needsUpdate = true; return t;
  };
  L.map = (k, o) => once('t:' + k, () => L.tex(imgs[k], o));
  L.canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  L.FONT = '"Barlow Condensed", "Arial Narrow", "Roboto Condensed", "Helvetica Neue", Arial, sans-serif';
  const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  L.rgb = rgb;
  L.mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  L.lum = h => { const c = rgb(h); return (c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114) / 255; };

  // ---- crests: vector art in a 200 x 200 box ------------------------------------------------------------
  // each: [shape, colour] painted in turn; colours: a main, b second, c light, d dark, m mirrored left and right
  const CREST = {
    wave: { edge: 'M14 140C16 78 56 26 112 23C160 21 194 54 193 100C192 148 150 178 100 178C58 178 22 164 14 140Z', parts: [
      ['M20 138C24 82 60 34 112 30C156 28 187 58 186 98C184 142 146 171 100 171C62 171 28 160 20 138Z', 'a'],
      ['M20 138C24 82 60 34 112 30C156 28 187 58 186 98C176 80 160 70 144 74C124 80 122 102 136 112C118 118 98 106 96 84C95 72 100 60 108 52C74 56 46 88 42 126C36 132 28 136 20 138Z', 'b'],
      ['M112 30C156 28 187 58 186 98C181 88 174 81 166 77C172 71 170 61 161 60C159 51 148 47 141 52C137 43 123 41 117 48C104 46 92 50 82 58C90 42 101 33 112 30Z', 'c'],
      ['M46 150C62 134 80 132 100 140C122 149 146 147 168 130C152 156 126 166 100 166C78 166 60 160 46 150Z', 'b'],
      ['M62 154C76 146 90 148 104 153C120 158 134 156 146 151C132 160 118 163 102 163C86 163 72 160 62 154Z', 'c']] },
    anvil: { edge: 'M-2 78C24 76 44 70 56 62L58 46L84 44L88 14L124 10L128 24L178 0L188 18L136 46L168 46L172 62L196 62L196 100L166 105C148 108 136 114 134 124L134 132L160 146L160 178L42 178L42 146L68 132L68 124C66 114 54 107 38 104C18 101 2 94 -2 78Z', parts: [
      ['M8 81C30 80 48 75 62 70L188 70L188 93L160 97C140 101 128 108 126 122L126 137L152 151L152 170L50 170L50 151L76 137L76 122C74 108 60 99 40 96C24 94 12 90 8 81Z', 'a'],
      ['M8 81C30 80 48 75 62 70L188 70L188 80L64 82C46 85 26 87 8 81Z', 'c'],
      ['M66 53L164 53L160 64L70 64Z', 'b'],
      ['M95 21L118 18L124 44L101 47Z', 'c'], ['M95 21L118 18L120 26L97 29Z', 'b'], ['M122 27L178 6L183 14L125 38Z', 'b'],
      ['M40 48L50 58L34 54ZM24 58L40 66L20 66ZM60 28L70 44L56 38ZM174 40L164 50L182 46Z', 'b'],
      ['M60 157L142 157L142 163L60 163Z', 'b'], ['M90 92L114 92L110 116L111 146L91 146L92 116Z', 'd']] },
    lynx: { edge: 'M100 192L70 178L44 160L14 148L20 126L8 108L26 90L20 44L12 4L46 30L68 44L100 38L132 44L154 30L188 4L180 44L174 90L192 108L180 126L186 148L156 160L130 178Z', parts: [
      ['M100 184L73 171L52 153L24 143L32 125L18 109L34 92L28 46L21 16L48 38L68 52L100 46L132 52L152 38L179 16L172 46L166 92L182 109L168 125L176 143L148 153L127 171Z', 'a'],
      ['M34 40L62 60L46 76L40 70Z', 'b', 1], ['M100 50L90 72L100 92L110 72Z', 'b'], ['M76 58L84 76L78 84L70 66Z', 'b', 1],
      ['M100 112L76 122L46 116L38 134L58 146L78 164L100 175Z', 'c', 1],
      ['M46 92L88 106L82 116L60 112Z', 'b', 1], ['M66 100L80 105L76 112L68 110Z', 'd', 1],
      ['M86 124L114 124L107 135L100 140L93 135Z', 'd'], ['M97 138L103 138L103 150L118 156L114 161L100 154L86 161L82 156L97 150Z', 'd'],
      ['M44 128L70 130L70 133L44 133ZM46 140L70 137L71 140L50 146Z', 'a', 1]] },
    stag: { edge: 'M100 196L78 182L70 150L58 126L52 112L30 108L12 88L44 76L60 76L62 72L38 62L18 38L14 2L36 20L40 -2L64 14L70 40L70 4L96 28L100 44L104 28L130 4L130 40L136 14L160 -2L164 20L186 2L182 38L162 62L138 72L140 76L156 76L188 88L170 108L148 112L142 126L130 150L122 182Z', parts: [
      ['M100 78L76 82L70 90L48 84L26 90L38 100L60 104L66 120L78 146L85 176L100 187Z', 'a', 1],
      ['M80 80L70 66L46 58L28 38L22 14L40 32L50 44L48 10L60 22L68 50L78 58L77 16L92 34L93 60L96 80Z', 'b', 1],
      ['M100 86L90 104L90 150L100 164Z', 'c', 1], ['M70 108L90 118L88 126L74 120Z', 'c', 1], ['M78 113L87 118L85 123L78 119Z', 'd', 1],
      ['M86 160L100 166L100 182L91 176Z', 'd', 1], ['M40 90L58 90L64 98L48 97Z', 'b', 1]] },
    lantern: { edge: 'M100 4C114 4 122 13 121 25L142 42L146 62L160 136L166 142L160 166L134 182L66 182L40 166L34 142L40 136L54 62L58 42L79 25C78 13 86 4 100 4Z', parts: [
      ['M100 11C109 11 114 17 113 25L136 45L139 60L61 60L64 45L87 25C86 17 91 11 100 11ZM100 18C96 18 94 21 94 25L106 25C106 21 104 18 100 18Z', 'a'],
      ['M62 66L138 66L152 136L48 136Z', 'd'],
      ['M100 72L134 72L145 131L100 131Z', 'b', 1],
      ['M100 70C122 92 130 104 124 120C120 130 111 133 100 133C89 133 78 129 76 117C74 104 88 98 92 86C94 80 97 76 100 70Z', 'c'],
      ['M101 94C111 106 115 112 112 121C110 127 106 129 100 129C94 129 89 126 88 120C87 112 95 109 98 102C99 99 100 97 101 94Z', 'b'],
      ['M41 142L159 142L153 162L131 175L69 175L47 162Z', 'a'], ['M52 150L148 150L146 157L54 157Z', 'b'],
      ['M78 66L84 66L78 136L70 136ZM122 66L116 66L122 136L130 136Z', 'a'],
      ['M34 74L8 66L10 78L32 84ZM30 100L4 102L6 112L30 110Z', 'b', 1]] },
    owl: { edge: 'M100 194L64 176L30 138L14 92L10 34L14 2L54 26L80 34L100 48L120 34L146 26L186 2L190 34L186 92L170 138L136 176Z', parts: [
      ['M100 186L68 169L37 134L22 90L18 36L20 14L52 34L78 42L100 58L122 42L148 34L180 14L182 36L178 90L163 134L132 169Z', 'a'],
      ['M100 72L74 54L30 40L34 62L56 70L92 92L100 104Z', 'b', 1],
      ['M64 74A28 28 0 1 0 64.1 74Z', 'c', 1], ['M64 84A18 18 0 1 0 64.1 84Z', 'b', 1], ['M66 92A10.5 10.5 0 1 0 66.1 92Z', 'd', 1], ['M60 95A4 4 0 1 0 60.1 95Z', 'c', 1],
      ['M88 108L112 108L108 128L100 144L92 128Z', 'c'], ['M100 108L112 108L108 128L100 144Z', 'b'],
      ['M100 150L84 138L70 142L84 156L100 166ZM100 168L86 158L78 162L100 178Z', 'b', 1]] },
  };
  /** Paint a club's crest centred at x, y, r wide each way; o.sx, o.sy stretch it for a canvas with odd pixels. */
  L.crest = (g, name, kit, x, y, r, o = {}) => {
    if (name.startsWith('own:')) { const p = F.custom && F.custom.logo(name.slice(4)); if (p) { const k = 2 * r / Math.max(p.naturalWidth, p.naturalHeight), w = p.naturalWidth * k * (o.sx || 1), h = p.naturalHeight * k * (o.sy || 1); g.save(); g.imageSmoothingQuality = 'high'; g.drawImage(p, x - w / 2, y - h / 2, w, h); g.restore(); return; } name = 'wave'; }
    const c = CREST[name], light = L.lum(kit.base) > 0.5, dark = [kit.base, kit.trim, kit.line, '#101318'].sort((a, b) => L.lum(a) - L.lum(b));
    // on a light jersey the crest keeps its club colours; on a dark one the outline lifts it off the cloth
    const col = o.col || { a: light ? kit.trim : L.mix(kit.base, '#000000', 0.12), b: light ? kit.line : kit.trim, c: '#f6f7f8', d: L.mix(dark[0], '#05070a', 0.5) }, line = o.line || (light ? L.mix(kit.trim, '#000000', 0.35) : '#f3f5f6');
    g.save(); g.translate(x, y); g.scale((r / 100) * (o.sx || 1), (r / 100) * (o.sy || 1)); g.translate(-100, -100);
    const edge = new Path2D(c.edge); g.lineJoin = 'round'; g.strokeStyle = line; g.lineWidth = 9; g.stroke(edge); g.fillStyle = line; g.fill(edge);
    for (const [d, k, m] of c.parts) {
      const p = new Path2D(d); g.fillStyle = col[k]; g.fill(p, 'evenodd');
      if (m) { g.save(); g.translate(200, 0); g.scale(-1, 1); g.fill(p, 'evenodd'); g.restore(); }
    }
    g.restore();
  };

  // ---- numerals: varsity blocks cut from strokes, in a 60 x 100 box ------------------------------------------
  const Q = { // outlines with cut corners; holes follow
    0: ['M12 0H48L60 12V88L48 100H12L0 88V12Z', 'M22 20V80H38V20Z'], 1: ['M14 0H40V80H54V100H6V80H18V24H6V10Z'],
    2: ['M12 0H48L60 12V44L48 56L24 70V80H60V100H0V62L12 52L38 38V20H22V32H0V12Z'], 3: ['M12 0H48L60 12V40L52 49L60 58V88L48 100H12L0 88V68H22V80H38V59H18V40H38V20H22V32H0V12Z'],
    4: ['M0 0H22V44H36V0H58V44H62V64H58V100H36V64H0Z'], 5: ['M2 0H58V20H24V36H48L60 48V88L48 100H12L0 88V68H22V80H38V56H2Z'],
    6: ['M12 0H48L60 12V30H38V20H22V38H48L60 50V88L48 100H12L0 88V12Z', 'M22 57V80H38V57Z'], 7: ['M0 0H60V20L40 100H16L36 22H0Z'],
    8: ['M12 0H48L60 12V40L53 49L60 58V88L48 100H12L0 88V58L7 49L0 40V12Z', 'M22 18V40H38V18Z', 'M22 58V82H38V58Z'], 9: ['M12 0H48L60 12V88L48 100H12L0 88V70H22V80H38V62H12L0 50V12Z', 'M22 20V43H38V20Z'],
  };
  /** Digits h tall centred on x, y; edge > 0 draws the outline that wide (box units). */
  L.digits = (g, n, x, y, h, fill, edge, w = 0) => {
    const s = String(n), k = h / 100, adv = 68, tot = s.length * adv - 8;
    g.save(); g.translate(x, y); g.scale(k, k); g.translate(-tot / 2, -50); g.lineJoin = 'miter'; g.miterLimit = 3;
    for (const pass of w > 0 ? [1, 0] : [0]) [...s].forEach((c, i) => {
      const p = new Path2D(Q[c].join('')); g.save(); g.translate(i * adv, 0);
      if (pass) { g.strokeStyle = edge; g.lineWidth = w * 2; g.stroke(p); } else { g.fillStyle = fill; g.fill(p, 'evenodd'); }
      g.restore();
    });
    g.restore();
  };

  // ---- jerseys ---------------------------------------------------------------------------------------------------
  // bands: [height from the hem or cuff, width, colour] in metres; each club cuts its own
  const CUT = {
    PVB: { hem: [[0.034, 0.060, 'line'], [0.047, 0.034, 'trim']], arm: [[0.300, 0.040, 'line'], [0.310, 0.020, 'trim'], [0.470, 0.056, 'line'], [0.482, 0.032, 'trim']], yoke: 'none' },
    KFF: { hem: [[0.040, 0.016, 'line'], [0.064, 0.080, 'trim'], [0.152, 0.016, 'line']], arm: [[0.440, 0.014, 'line'], [0.462, 0.060, 'trim'], [0.530, 0.014, 'line']], yoke: 'point' },
    BBL: { hem: [[0.050, 0.030, 'trim'], [0.092, 0.030, 'line'], [0.134, 0.030, 'trim']], arm: [[0.290, 0.028, 'trim'], [0.328, 0.028, 'line'], [0.366, 0.028, 'trim']], yoke: 'thin' },
    ASH: { hem: [[0.050, 0.100, 'line'], [0.068, 0.064, 'trim']], arm: [[0.280, 0.070, 'line'], [0.294, 0.042, 'trim'], [0.460, 0.070, 'line'], [0.474, 0.042, 'trim']], yoke: 'none' },
    STA: { hem: [[0.044, 0.070, 'trim']], arm: [[0.170, 0.150, 'trim'], [0.460, 0.050, 'trim']], yoke: 'none', slash: 1 },
    DSK: { hem: [[0.050, 0.022, 'line'], [0.088, 0.044, 'trim']], arm: [[0.300, 0.022, 'line'], [0.336, 0.044, 'trim']], yoke: 'none', slash: 2 },
  };
  /** A club's jersey as one picture laid out like the model's texture. */
  L.jersey = (team, kit, size = 2048) => {
    const c = L.canvas(size, size), g = c.getContext('2d'), k = kit, cut = CUT[team.key || team.id], W = size, V = v => (1 - v) * size; // v up, canvas down
    const SX = W / 1.42, SY = W / 1.48;
    g.fillStyle = k.base; g.fillRect(0, 0, W, W);
    // hem, cuff, collar and shoulder stripes are drawn by the cloth itself, along the garment's own edges (L.bands)
    for (const cx of [0.25, 0.75]) {
      const X = m => cx * W + m * SX, Y = v => V(v);
      if (cut.slash) for (const s of [-1, 1]) { g.fillStyle = k.trim; g.beginPath(); g.moveTo(X(s * 0.31), Y(0.72)); g.lineTo(X(s * 0.14), Y(0.50)); g.lineTo(X(s * 0.20), Y(0.50)); g.lineTo(X(s * 0.31), Y(0.645)); g.fill(); if (cut.slash > 1) { g.fillStyle = k.line; g.beginPath(); g.moveTo(X(s * 0.31), Y(0.748)); g.lineTo(X(s * 0.115), Y(0.50)); g.lineTo(X(s * 0.130), Y(0.50)); g.lineTo(X(s * 0.31), Y(0.728)); g.fill(); } }
    }
    const X = m => 0.25 * W + m * SX;
    L.crest(g, team.crest, k, X(0), V(0.800), 0.138 * SX, { sy: SY / SX });
    return c;
  };
  /** A club's stripes for the cloth shader: [from the edge, width, colour (0 trim, 1 line, 2 dark), 0 hem | 1 arm]. */
  L.bands = (team, kit) => {
    const cut = CUT[team.key || team.id], out = []; for (const [k, l] of [[0, cut.hem], [1, cut.arm]]) for (const [y, h, c] of l) out.push(new T3.Vector4(y - (k ? 0.17 : 0), h, c === 'trim' ? 0 : 1, k));
    while (out.length < 10) out.push(new T3.Vector4(9, 0, 0, 0)); const pale = [kit.line, kit.trim, kit.base].sort((a, b) => L.lum(b) - L.lum(a)), light = L.lum(kit.base) > 0.5; return { bands: out, neck: light ? kit.trim : pale[0], inset: light ? kit.line : kit.trim, lace: light ? '#f2f1ec' : '#f4f3ee', wave: cut.wave ? 0.009 : 0, trim: kit.trim, line: kit.line, yoke: { none: 0, point: 1, round: 2, thin: 3 }[cut.yoke] };
  };
  /** Black and white stripes, black shoulders for the officials. */
  L.stripes = (size = 1024) => {
    const c = L.canvas(size, size), g = c.getContext('2d'), W = size, V = v => (1 - v) * size, n = 13;
    g.fillStyle = '#f1f2f2'; g.fillRect(0, 0, W, W); g.fillStyle = '#101113';
    for (const cx of [0.25, 0.75]) for (let i = 0; i < n; i++) if (i % 2 === 0) { const w = 0.47 / n; g.fillRect((cx - 0.235 + i * w) * W, V(1), w * W, V(0.38) - V(1)); }
    for (let i = 0; i < 9; i++) if (i % 2 === 0) g.fillRect(0, V(0.36) + i * 0.040 * W, W, 0.040 * W);
    g.fillRect(0, V(1), W, V(0.955) - V(1)); g.fillRect(0, V(0.03), W, W);
    return c;
  };
  /** Names and numbers of a club: red is the fill, green the outline. Cells of 4 x 5. */
  L.numbers = (list, size = 2048) => {
    const c = L.canvas(size, size), g = c.getContext('2d'), w = size / 4, h = size / 5; g.fillStyle = '#000'; g.fillRect(0, 0, size, size);
    list.forEach((p, i) => {
      const x = (i % 4) * w, y = Math.floor(i / 4) * h; g.save(); g.beginPath(); g.rect(x + 2, y + 2, w - 4, h - 4); g.clip();
      L.digits(g, p.num, x + w / 2, y + h * 0.615, h * 0.60, '#ff0000', '#00ff00', 7);
      if (p.letter) { g.font = `700 ${h * 0.17}px ${L.FONT}`; g.textBaseline = 'middle'; g.textAlign = 'center'; g.lineWidth = h * 0.022; g.strokeStyle = '#00ff00'; g.strokeText(p.letter, x + w * 0.062, y + h * 0.42); g.fillStyle = '#ff0000'; g.fillText(p.letter, x + w * 0.062, y + h * 0.42); }
      const t = p.last.toUpperCase(); let f = h * 0.185; g.font = `700 ${f}px ${L.FONT}`; const m = g.measureText(t).width + (t.length - 1) * f * 0.06, fit = Math.min(1, w * 0.90 / m); g.textBaseline = 'middle'; g.textAlign = 'left';
      let cx = x + w / 2 - m * fit / 2; g.fillStyle = '#ff0000';
      for (const ch of t) { g.save(); const q = (cx - x - w / 2) / (w / 2); g.translate(cx, y + h * 0.160 + q * q * h * 0.030); g.scale(fit, 1); g.fillText(ch, 0, 0); cx += (g.measureText(ch).width + f * 0.06) * fit; g.restore(); }
      g.restore();
    });
    return c;
  };

  // ---- equipment: a colour, a roughness and a metalness for every area of the zone map ------------------------------
  const ZONES = ['none', 'pants', 'pantsStripe', 'shell', 'shellTrim', 'glove', 'gloveAccent', 'palm', 'sock', 'sockA', 'sockB', 'boot', 'bootAccent', 'holder', 'steel', 'strap', 'pad', 'padA', 'padB', 'cage', 'foam', 'trouser', 'tape', 'lace', 'pg00', 'pg01', 'pg02', 'pg10', 'pg11', 'pg12', 'pg20', 'pg21', 'pg22', 'liner', 'netgap', 'elastic', 'pg001', 'pg011', 'pg021', 'pg101', 'pg111', 'pg121', 'pg201', 'pg211', 'pg221', 'pg002', 'pg012', 'pg022', 'pg102', 'pg112', 'pg122', 'pg202', 'pg212', 'pg222'], NZ = ZONES.length;
  const SURF = { shell: [0.20, 0], shellTrim: [0.28, 0], pants: [0.78, 0], pantsStripe: [0.75, 0], glove: [0.62, 0], gloveAccent: [0.6, 0], palm: [0.86, 0], sock: [0.94, 0], sockA: [0.94, 0], sockB: [0.94, 0], boot: [0.40, 0], bootAccent: [0.38, 0.2], holder: [0.34, 0], steel: [0.20, 1], strap: [0.7, 0], pad: [0.44, 0], padA: [0.44, 0], padB: [0.44, 0], cage: [0.28, 1], foam: [0.95, 0], trouser: [0.88, 0], tape: [0.9, 0], lace: [0.92, 0], liner: [0.95, 0], netgap: [0.98, 0], elastic: [0.96, 0] };
  /** The paint jobs of a goalie's pads and gloves share one map: pgXYZ is colour X in the banded one, colour Y in the bladed one and colour Z (none: 0) in the one with long stripes. */
  L.PADS = { bands: 'Bands', blade: 'Blade', sweep: 'Long stripes', plain: 'Plain' };
  const paintJob = (n, design) => (design === 'bands' ? ['pad', 'padA', 'padCut'][n[2]] : design === 'blade' ? ['pad', 'padA', 'padB'][n[3]] : design === 'sweep' ? ['pad', 'padA', 'padB'][n[4] || 0] : 'pad');
  L.paint = (kind, k) => {
    const o = { none: '#202226', palm: kind === 'goalie' ? '#dcdddb' : '#43403b', liner: '#d2d3cf', netgap: '#5a5f64', elastic: '#cfc4a2', boot: '#0e0f11', bootAccent: '#8b9299', holder: '#eceeef', steel: '#dfe5ea', strap: '#17181a', cage: '#cdd3d8', foam: '#141517', trouser: '#0b0c0e', tape: '#ece9e1', lace: '#ebe8e0', pad: '#f3f4f4' };
    if (kind === 'official') return Object.assign(o, { shell: '#0d0e10', shellTrim: '#0d0e10', glove: '#111214', gloveAccent: '#111214', palm: '#c99a7c' });
    const light = L.lum(k.base) > 0.5, second = light ? k.trim : k.base;
    return Object.assign(o, { pants: k.pants, pantsStripe: k.stripe, shell: k.helmet, shellTrim: k.trim, glove: k.gloves, gloveAccent: k.gloveTrim, sock: k.base, sockA: k.trim, sockB: k.line, padA: second, padB: light ? k.line : k.trim });
  };
  const zones = kind => once('z:' + kind, () => { const i = imgs[kind + '_gear_zone'], c = L.canvas(i.width, i.height), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingEnabled = false; g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, i.width, i.height).data, o = new Uint8Array(i.width * i.height); for (let k = 0; k < o.length; k++) o[k] = d[k * 4]; return { w: i.width, h: i.height, o }; });
  const paintZones = (kind, pick, step, clear) => {
    const z = zones(kind), w = z.w / step, h = z.h / step, c = L.canvas(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), t = new Uint8Array(NZ * 3), al = new Uint8Array(NZ).fill(255), O = z.o, W = z.w;
    ZONES.forEach((n, i) => { if (clear) al[i] = clear(n); const q = pick(n); t[i * 3] = q[0]; t[i * 3 + 1] = q[1]; t[i * 3 + 2] = q[2]; });
    const n2 = step * step; // average the cells under each pixel, so edges between two colours stay smooth
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const at = y * step * W + x * step, one = O[at], k = (y * w + x) * 4;
      if (O[at + step - 1] === one && O[at + (step - 1) * W] === one && O[at + (step - 1) * (W + 1)] === one) { im.data[k] = t[one * 3]; im.data[k + 1] = t[one * 3 + 1]; im.data[k + 2] = t[one * 3 + 2]; im.data[k + 3] = al[one]; continue; }
      let r = 0, gg = 0, b = 0, aa = 0; for (let j = 0; j < step; j++) for (let i = 0; i < step; i++) { const q = z.o[(y * step + j) * z.w + x * step + i] * 3; aa += al[q / 3]; r += t[q]; gg += t[q + 1]; b += t[q + 2]; }
      im.data[k] = r / n2; im.data[k + 1] = gg / n2; im.data[k + 2] = b / n2; im.data[k + 3] = aa / n2;
    }
    g.putImageData(im, 0, 0); return c;
  };
  /** over: a goalie's own colours for his pads and gloves. The shell is marked (alpha 200) so the mask's own paint can go there. */
  L.gearColor = (kind, kit, step = 2, over, design = 'bands') => { const p = Object.assign(L.paint(kind, kit), over); if (!p.padCut) p.padCut = p.pad; return paintZones(kind, n => rgb(p[n[0] === 'p' && n[1] === 'g' ? paintJob(n, design) : n] || '#202226'), step, kind === 'goalie' ? n => (n === 'shell' || n === 'shellTrim' ? 200 : 255) : null); };
  L.gearSurf = (kind, step = 2) => paintZones(kind, n => { const s = SURF[n[0] === 'p' && n[1] === 'g' ? 'pad' : n] || [0.8, 0]; return [255, s[0] * 255, s[1] * 255]; }, step);

  // ---- sticks: butt end at the bottom of the picture, toe at the top --------------------------------------------------
  const DECK = [['#15171a', '#d8dde1'], ['#1a1c20', '#c8322b'], ['#e9ebec', '#1d2126'], ['#14181c', '#2f8fd0'], ['#191a1c', '#e2b23a']];
  L.stickTex = goalie => once('stick' + goalie, () => { // five decks side by side, then one in each club's colours for the goalies
    const n = L.WOODS, w = 64 * n, h = 1024, c = L.canvas(w * 2, h * 2), g = c.getContext('2d'); g.scale(2, 2);
    // a stick is wrapped once round: its two flat sides lie at a quarter and at three quarters of the way
    const word = (text, x, y, size, wide, col) => { for (const [at, turn] of [[16, -1], [48, 1]]) { g.save(); g.translate(x + 2.5 + at * 0.92, y); g.rotate(turn * Math.PI / 2); g.scale(wide, 1); g.fillStyle = col; g.font = `italic 800 ${size}px ${L.FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 0.5); g.restore(); } };
    DECK.forEach(([a, b], i) => {
      const x = i * 64; g.fillStyle = a; g.fillRect(x, 0, 64, h); const y = v => h - v * h, r = (v0, v1, col) => { g.fillStyle = col; g.fillRect(x, y(v1), 64, (v1 - v0) * h); };
      r(0.30, 0.52, b); r(0.325, 0.495, a); word(['RIVET 7', 'KESTREL', 'NORDSKAR', 'VOLT 90', 'TAMARACK'][i], x, y(0.41), 15, 1.1, b);
      r(0, 0.11, '#efede6'); for (let v = 0; v < 0.11; v += 0.013) r(v, v + 0.002, '#cfccc2'); r(0, 0.018, '#dcd9cf');
      const v0 = goalie ? 0.80 : 0.835; r(v0, 0.985, i === 2 ? '#e9e7e0' : '#17181a'); for (let v = v0; v < 0.985; v += 0.014) r(v, v + 0.002, i === 2 ? '#c9c6bd' : '#2a2c2f');
    });
    const t = L.tex(c, { color: true });
    /** A goalie's stick for club 0 or 1: the paddle in the second colour with the name along it, white tape on blade and knob. */
    t.club = (side, kit) => {
      const x = (DECK.length + side) * 64, y = v => h - v * h, r = (v0, v1, col, a = 0, b = 64) => { g.fillStyle = col; g.fillRect(x + a, y(v1), b - a, (v1 - v0) * h); }, near = Math.abs(L.lum(kit.base) - L.lum(kit.trim)) < 0.06, ink = near ? kit.line : kit.base;
      g.setTransform(2, 0, 0, 2, 0, 0); r(0, 1, kit.base); r(0.44, 0.76, kit.trim); g.save(); g.beginPath(); g.rect(x, 0, 64, h); g.clip();
      for (let k = 0; k < 9; k++) { const v = 0.09 + k * 0.040; g.fillStyle = k % 3 === 2 ? kit.line : kit.trim; g.beginPath(); g.moveTo(x, y(v)); g.lineTo(x + 64, y(v + 0.030)); g.lineTo(x + 64, y(v + 0.045)); g.lineTo(x, y(v + 0.015)); g.fill(); }
      g.restore();
      word('TAMARACK', x, y(0.60), 15, 4.0, ink); r(0.765, 1, '#ece7da'); for (let v = 0.765; v < 1; v += 0.016) r(v, v + 0.0022, '#cbc5b5'); r(0, 0.075, '#efede6'); for (let v = 0; v < 0.075; v += 0.012) r(v, v + 0.002, '#cfccc2'); t.needsUpdate = true;
    };
    return t;
  });
  L.DECKS = DECK.length; L.WOODS = DECK.length + 2;

  // ---- the building's light, as seen from the ice: used by everything that shines ----------------------------------------
  L.environment = renderer => {
    const s = new T3.Scene(), add = (geo, col, k, x, y, z, rx) => { const m = new T3.Mesh(geo, new T3.MeshBasicMaterial({ color: new T3.Color(col).multiplyScalar(k), side: T3.DoubleSide })); m.position.set(x, y, z); if (rx !== undefined) m.rotation.x = rx; s.add(m); return m; };
    add(new T3.BoxGeometry(110, 40, 80), '#0c1016', 1, 0, 19.9, 0);                            // the dark bowl
    add(new T3.PlaneGeometry(61, 26), '#eef4fa', 0.86, 0, -0.02, 0, -Math.PI / 2);              // the ice throws light back up
    for (let i = 0; i < 2; i++) for (let j = 0; j < 9; j++) add(new T3.PlaneGeometry(4.4, 1.7), '#f4f8ff', 42, -26 + j * 6.5, 21, i ? 8.5 : -8.5, Math.PI / 2);
    for (let j = 0; j < 4; j++) add(new T3.PlaneGeometry(5, 1.2), '#f4f8ff', 26, -18 + j * 12, 22, 0, Math.PI / 2);
    for (const z of [-1, 1]) { add(new T3.PlaneGeometry(58, 1.1), '#dfe8ef', 0.55, 0, 0.55, z * 13); add(new T3.PlaneGeometry(90, 0.8), '#5e86b8', 1.6, 0, 11.6, z * 33); add(new T3.PlaneGeometry(90, 9), '#1b2027', 1.3, 0, 6, z * 26); }
    for (const x of [-1, 1]) { const m = add(new T3.PlaneGeometry(26, 1.1), '#dfe8ef', 0.55, x * 30.5, 0.55, 0); m.rotation.y = Math.PI / 2; const n = add(new T3.PlaneGeometry(60, 0.8), '#5e86b8', 1.6, x * 50, 11.6, 0); n.rotation.y = Math.PI / 2; }
    const p = new T3.PMREMGenerator(renderer), rt = p.fromScene(s, 0.012, 0.1, 200, { position: new T3.Vector3(0, 1.2, 0) }); p.dispose();
    s.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    return rt.texture;
  };
})(globalThis.FSH);
