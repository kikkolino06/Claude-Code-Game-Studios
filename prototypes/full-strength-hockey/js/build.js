// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// The parts of the hall that come in thousands, built from rules and not from models: seats that
// tip up when nobody sits in them, stairs with lit edges, handrails, roof trusses, catwalks,
// cables, loudspeakers and air ducts. Each kind is one mesh drawn many times.
(function (F) {
  const T3 = globalThis.THREE, { M } = F, K = F.RINK, L = F.Look;

  /** Several simple shapes joined into one, each at its own place: [geometry, x, y, z, turn about x]. */
  function join(list) {
    const P = [], N = [], I = []; for (const [g, x, y, z, a = 0, b = 0] of list) { const q = g.clone(); if (a) q.rotateX(a); if (b) q.rotateZ(b); q.translate(x, y, z); const base = P.length / 3; P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); for (const i of q.index.array) I.push(base + i); }
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T3.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
  }
  /** A board with a rounded front, bent along its width: a seat or its back. */
  function shell(w, h, t, dish, nx, ny) {
    const P = [], N = [], I = [], at = (a, b, s) => { const x = (a - 0.5) * w, y = (b - 0.5) * h, e = Math.min(1, 6 * Math.min(a, 1 - a, b, 1 - b)); return [x * (1 - 0.05 * b), y, dish * (4 * (a - 0.5) * (a - 0.5) - 1) + 0.6 * dish * Math.sin(b * 3.1) + s * t * (0.35 + 0.65 * e)]; };
    for (const s of [1, -1]) { const base = P.length / 3; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const a = i / nx, b = j / ny, p = at(a, b, s), dx = at(a + 0.01, b, s), dy = at(a, b + 0.01, s), n = F.V.unit(F.V.cross(F.V.sub(dx, p), F.V.sub(dy, p))); P.push(...p); N.push(n[0] * s, n[1] * s, n[2] * s); if (i && j) { const k = base + j * (nx + 1) + i, o = k - nx - 1; s > 0 ? I.push(o - 1, o, k - 1, o, k, k - 1) : I.push(o - 1, k - 1, o, o, k - 1, k); } } }
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T3.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
  }

  /** seats: [x, y, z, facing, taken]; aisles: [s, d, y, rise, run]; along(s, d): a place by the boards' line. */
  F.furnish = function (arena, { seats, aisles, along }, q) {
    const S = F.Surface, size = q.tex > 1024 ? 1024 : 512, own = [], many = (g, m, list, main = true) => { const o = arena.many(g, m, list, main); o.receiveShadow = false; own.push(o); return o; }, box = new T3.BoxGeometry(1, 1, 1);
    // seats: the pan lies down under a guest and stands up behind an empty place
    const plastic = S.lay(new T3.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55, envMapIntensity: 0.30 }), 'seat', { size, deep: 0.5 }), fine = q.crowd >= 1, back = shell(0.46, 0.44, 0.016, 0.022, fine ? 4 : 2, 2), pan = shell(0.44, 0.40, 0.018, 0.016, fine ? 3 : 2, 2);
    const down = join([[back, 0, 0.66, -0.24, -0.16], [pan, 0, 0.43, -0.02, -1.50]]), up = join([[back, 0, 0.66, -0.24, -0.16], [pan, 0, 0.60, -0.17, -0.10]]), put = ([x, y, z, a]) => o => { o.position.set(x, y, z); o.rotation.y = a; };
    arena.chairs = [down, up].map((g, i) => { const l = seats.filter(s => !!s[4] === !i); return l.length ? many(g, plastic, l.map(put)) : null; });
    // stairs between the blocks: a half step on every row, a bright edge on each
    const stone = S.lay(new T3.MeshStandardMaterial({ color: '#4a4e54', roughness: 0.9, envMapIntensity: 0.30 }), 'concrete', { size, deep: 0.8, scale: 0.6 }), edge = new T3.MeshBasicMaterial({ color: new T3.Color(0.34, 0.32, 0.26) }), rail = S.lay(new T3.MeshStandardMaterial({ color: '#c3cad0', roughness: 0.34, metalness: 1, envMapIntensity: 0.55 }), 'steel', { size, deep: 0.5 });
    const step = [], lip = [], bars = [], posts = [];
    aisles.forEach(([s, d, y, rise, run], i) => { const w = 0.98, half = d - run * 0.5, [x, z, nx, nz] = along(s, d - run * 0.25), a = Math.atan2(nx, nz); step.push(o => { o.position.set(x, y - rise * 0.75, z); o.rotation.y = a; o.scale.set(w, rise * 0.5, run * 0.5); });
      for (const [dd, yy] of [[half + 0.024, y - rise * 0.5 + 0.004], [d + 0.024, y + 0.004]]) { const [ex, ez] = along(s, dd); lip.push(o => { o.position.set(ex, yy, ez); o.rotation.y = a; o.scale.set(w, 0.008, 0.045); }); }
      const [px, pz] = along(s, d + 0.10); if (i % 2 === 0) posts.push(o => { o.position.set(px, y + 0.46, pz); o.scale.set(0.034, 0.94, 0.034); }); });
    const by = new Map(); aisles.forEach(l => { const k = Math.round(l[0] * 50); if (!by.has(k)) by.set(k, []); by.get(k).push(l); });
    for (const l of by.values()) for (let i = 0; i + 1 < l.length; i++) { const [s, d, y] = l[i], [, d2, y2] = l[i + 1]; if (d2 - d > 2) continue; const [x0, z0, nx, nz] = along(s, d + 0.10), [x1, z1] = along(s, d2 + 0.10), len = Math.hypot(x1 - x0, y2 - y, z1 - z0); bars.push(o => { o.rotation.order = 'YXZ'; o.position.set((x0 + x1) / 2, (y + y2) / 2 + 0.92, (z0 + z1) / 2); o.rotation.y = Math.atan2(nx, nz); o.rotation.x = -Math.atan2(y2 - y, d2 - d); o.scale.set(0.036, 0.036, len + 0.03); }); }
    many(box, stone, step); many(box, edge, lip); many(new T3.CylinderGeometry(0.5, 0.5, 1, 10).rotateX(Math.PI / 2), rail, bars); many(new T3.CylinderGeometry(0.5, 0.5, 1, 8), rail, posts);
    // the roof: trusses of round bars, walkways with rails, ducts, and what hangs from them
    const steel = S.lay(new T3.MeshStandardMaterial({ color: '#3a4048', roughness: 0.75, metalness: 0.5, envMapIntensity: 0.6 }), 'steel', { size, deep: 0.4 }), skin = S.lay(new T3.MeshStandardMaterial({ color: '#7f878e', roughness: 0.55, metalness: 0.9, envMapIntensity: 0.55 }), 'steel', { size, deep: 0.5, turn: true }), black = new T3.MeshStandardMaterial({ color: '#0e1013', roughness: 0.7, envMapIntensity: 0.5 });
    const tube = [], rod = (a, b, r) => o => { const d = new T3.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length(); o.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); o.quaternion.setFromUnitVectors(new T3.Vector3(0, 1, 0), d.normalize()); o.scale.set(r * 2, len, r * 2); };
    for (let i = -5; i <= 5; i++) { const x = i * 7.4 + 3.7, y0 = 24.0, h = z => 2.0 + 2.6 * (1 - (z / 39) * (z / 39)); if (Math.abs(x) > 39) continue; for (const e of [-0.55, 0.55]) { for (let z = -36; z < 36; z += 4) { tube.push(rod([x + e, y0, z], [x + e, y0, z + 4], 0.085), rod([x, y0 + h(z), z], [x, y0 + h(z + 4), z + 4], 0.075), rod([x + e, y0, z], [x, y0 + h(z + 2), z + 2], 0.045), rod([x, y0 + h(z + 2), z + 2], [x + e, y0, z + 4], 0.045)); if (e > 0) tube.push(rod([x - e, y0, z], [x + e, y0, z], 0.035), rod([x - e, y0, z], [x + e, y0, z + 4], 0.030)); } } }
    for (const z of [-13.2, 13.2]) { for (const e of [-0.55, 0.55]) { for (const [y, r] of [[22.0, 0.05], [22.55, 0.022], [23.05, 0.026]]) for (let x = -36; x < 36; x += 6) tube.push(rod([x, y, z + e], [x + 6, y, z + e], r)); for (let x = -36; x <= 36; x += 2) tube.push(rod([x, 22.0, z + e], [x, 23.05, z + e], 0.02)); } }
    for (const [x, z] of [[-4, -3], [4, -3], [-4, 3], [4, 3]]) tube.push(rod([x, 19.4, z], [x * 1.25, 24.2, z * 1.5], 0.016)); for (const x of [-21, 21]) for (const z of [-15, 15]) tube.push(rod([x, 21.9, z], [x, 24.1, z], 0.016));
    many(new T3.CylinderGeometry(0.5, 0.5, 1, fine ? 7 : 5), steel, tube);
    many(box, black, [-13.2, 13.2].map(z => o => { o.position.set(0, 21.97, z); o.scale.set(72, 0.04, 1.06); }));
    { const l = []; for (const z of [-31, 31]) for (let i = 0; i < 9; i++) { l.push(o => { o.position.set(-36 + i * 8 + 4, 22.6, z); o.rotation.z = Math.PI / 2; o.scale.set(1.3, 7.9, 1.3); }); l.push(o => { o.position.set(-36 + i * 8, 22.6, z); o.rotation.z = Math.PI / 2; o.scale.set(1.38, 0.10, 1.38); }); } many(new T3.CylinderGeometry(0.5, 0.5, 1, 20), skin, l); }
    { const l = []; for (const [x, z, a] of [[-21, -15, 0.35], [21, -15, -0.35], [-21, 15, Math.PI - 0.35], [21, 15, Math.PI + 0.35]]) for (let i = 0; i < 8; i++) { const t = 0.05 + i * i * 0.012, y = 21.5 - i * 0.36, out = -0.02 * i * i, n = [Math.sin(a + Math.PI), Math.cos(a + Math.PI)]; l.push(o => { o.rotation.order = 'YXZ'; o.position.set(x + n[0] * out, y, z + n[1] * out); o.rotation.set(t, a + Math.PI, 0); o.scale.set(1.15, 0.33, 0.52); }); } many(box, black, l); }
    return own;
  };
})(globalThis.FSH);
