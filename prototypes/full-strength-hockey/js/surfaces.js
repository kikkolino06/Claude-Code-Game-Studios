// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// Building materials, made by arithmetic when the game starts: for each one a picture that repeats
// without a seam and holds the lean of its surface (two channels), its roughness and its colour. They
// are laid on by place in the building, not by texture coordinates, so nothing stretches.
(function (F) {
  const T3 = globalThis.THREE, { M } = F;

  // The pictures are filled row by row, and the noise knows which point is being filled: the row's cells are
  // blended once for the whole row and the columns' cells are looked up, which leaves one blend for each point.
  let size = 0, X = 0, Y = 0;
  const cells = n => { const lo = new Uint16Array(size), hi = new Uint16Array(size), k = new Float32Array(size); for (let q = 0; q < size; q++) { const x = (q + 0.5) / size * n, i = Math.floor(x); lo[q] = i % n; hi[q] = (i + 1) % n; k[q] = M.ease(x - i); } return { lo, hi, k }; };
  /** Smooth noise that repeats after n cells, read at the point that is being filled. */
  function noise(n, r) {
    const g = new Float32Array(n * n), c = cells(n), row = new Float32Array(n); for (let i = 0; i < g.length; i++) g[i] = r(); let at = -1;
    return () => { if (at !== Y) { at = Y; const a = c.lo[Y] * n, b = c.hi[Y] * n, k = c.k[Y]; for (let i = 0; i < n; i++) row[i] = g[a + i] + (g[b + i] - g[a + i]) * k; } const p = row[c.lo[X]]; return p + (row[c.hi[X]] - p) * c.k[X]; };
  }
  const layers = (r, l) => { const q = l.map(([n]) => noise(n, r)), w = l.map(e => e[1] / l.reduce((s, v) => s + v[1], 0)); return () => { let s = 0; for (let i = 0; i < q.length; i++) s += w[i] * q[i](); return s; }; };
  const bump = (d, w) => Math.exp(-d * d / (w * w)), near = v => Math.abs(v - Math.round(v));

  /** name: [metres one picture covers, maker(random) => (u, v) => [height in mm, roughness, colour 0..1]] */
  const SETS = {
    concrete: [2.4, r => { const big = layers(r, [[4, 1], [9, 0.6], [21, 0.35]]), fine = layers(r, [[64, 1], [128, 0.8]]), pit = noise(90, r), wet = layers(r, [[3, 1], [7, 0.7]]); return (u, v) => { const hole = M.sat((pit(u, v) - 0.86) * 9), joint = bump(near(u), 0.0035) + bump(near(v), 0.0035), stain = M.sat((wet(u, v) - 0.52) * 4); return [0.9 * big(u, v) + 0.5 * fine(u, v) - 1.3 * hole - 2.2 * joint, 0.78 + 0.16 * fine(u, v) - 0.30 * stain, (0.74 + 0.30 * big(u, v) + 0.10 * (fine(u, v) - 0.5)) * (1 - 0.35 * joint) * (1 - 0.22 * hole) * (1 - 0.20 * stain)]; }; }],
    steel: [1.2, r => { const g = Array.from({ length: 512 }, () => r()), s = (v, n) => { const a = v * n, i = Math.floor(a); return M.lerp(g[((i % n) + n) % n], g[(((i + 1) % n) + n) % n], a - i); }, rub = layers(r, [[5, 1], [13, 0.6]]), long = noise(6, r); return (u, v) => { const line = 0.6 * s(v, 256) + 0.4 * s(v + 0.03 * long(u, v), 97), worn = rub(u, v); return [0.16 * line, 0.30 + 0.22 * line + 0.22 * worn, 0.84 + 0.12 * line + 0.10 * (worn - 0.5)]; }; }],
    rubber: [0.5, r => { const dirt = layers(r, [[6, 1], [17, 0.7], [60, 0.4]]); return (u, v) => { const n = 12, odd = Math.floor(v * n) % 2 * 0.5, d = Math.hypot(near(u * n + odd), near(v * n)), stud = M.sat((0.34 - d) * 9), q = dirt(u, v); return [2.0 * stud + 0.3 * q, 0.90 - 0.18 * stud * (1 - q), 0.80 + 0.25 * stud * q + 0.20 * q]; }; }],
    plastic: [1.6, r => { const wave = layers(r, [[5, 1], [11, 0.5]]), skin = noise(110, r), S = Array.from({ length: 46 }, () => { const a = r() * 6.283; return [r(), r(), Math.cos(a), Math.sin(a), 0.03 + 0.14 * r(), 0.0006 + 0.0009 * r(), 0.4 + 0.6 * r()]; }); const map = new Float32Array(size * size), reach = q => Math.ceil((q[4] + 0.02) * size); // each scratch once, in the box round it
      for (const q of S) { const [x, y, c, s, l, w, k] = q, R = reach(q), i0 = Math.round(x * size), j0 = Math.round(y * size); for (let j = j0 - R; j <= j0 + R; j++) for (let i = i0 - R; i <= i0 + R; i++) { const X0 = ((i % size) + size) % size, Y0 = ((j % size) + size) % size, u = (X0 + 0.5) / size, v = (Y0 + 0.5) / size, dx = u - x - Math.round(u - x), dy = v - y - Math.round(v - y), a = dx * c + dy * s; if (Math.abs(a) >= l) continue; const b = -dx * s + dy * c + a * a * 0.4; if (Math.abs(b) < w * 4) { const e = Y0 * size + X0; map[e] = Math.max(map[e], k * bump(b, w) * M.sat((l - Math.abs(a)) * 40)); } } }
      return (u, v) => { const cut = map[Y * size + X]; return [0.35 * wave(u, v) + 0.035 * skin(u, v) - 0.30 * cut, 0.40 + 0.14 * wave(u, v) + 0.34 * cut, 1 - 0.10 * cut - 0.05 * wave(u, v)]; }; }],
    seat: [0.6, r => { const peel = noise(120, r), wear = layers(r, [[4, 1], [10, 0.6]]); return (u, v) => [0.10 * peel(u, v), 0.42 + 0.26 * wear(u, v), 0.90 + 0.16 * wear(u, v)]; }],
    weave: [0.16, r => { const n = 40, slub = noise(24, r); return (u, v) => { const a = Math.sin(u * n * M.PI2), b = Math.sin(v * n * M.PI2), over = (Math.floor(u * n) + Math.floor(v * n)) % 2 ? Math.abs(a) : Math.abs(b); return [0.32 * over + 0.12 * slub(u, v), 0.90, 0.80 + 0.22 * over + 0.08 * (slub(u, v) - 0.5)]; }; }],
  };
  const made = new Map();
  /** The picture for a material, built the first time it is asked for. */
  function picture(name, n) {
    const key = name + n; if (made.has(key)) return made.get(key); size = n; const [metres, make] = SETS[name], at = make(F.stream(911 + name.length * 37 + name.charCodeAt(0))), h = new Float32Array(n * n), d = new Uint8Array(n * n * 4), px = metres * 1000 / n;
    for (Y = 0; Y < n; Y++) for (X = 0; X < n; X++) { const x = X, y = Y, [z, ro, c] = at((x + 0.5) / n, (y + 0.5) / n), k = y * n + x; h[k] = z; d[k * 4 + 2] = M.sat(ro) * 255; d[k * 4 + 3] = M.sat(c * 0.8) * 255; }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const gx = (h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n]) / (2 * px), gy = (h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x]) / (2 * px), k = (y * n + x) * 4; d[k] = 127.5 - 127 * M.clamp(gx * 1.6, -1, 1); d[k + 1] = 127.5 - 127 * M.clamp(gy * 1.6, -1, 1); }
    const t = new T3.DataTexture(d, n, n, T3.RGBAFormat); t.wrapS = t.wrapT = T3.RepeatWrapping; t.magFilter = T3.LinearFilter; t.minFilter = T3.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; made.set(key, t); return t;
  }

  F.Surface = {
    names: Object.keys(SETS), picture,
    /** Lay a surface on a standard material. o: { size: pixels, deep: how strong the relief, scale: larger is coarser, rough: how much of its roughness counts, turn: true runs it the other way } */
    lay(mat, name, o = {}) {
      const { size = 512, deep = 1, scale = 1, rough = 0.8, turn = false } = o, was = mat.onBeforeCompile, key = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '', own = was && was !== T3.Material.prototype.onBeforeCompile, k = (1 / (SETS[name][0] * scale)).toFixed(5), tex = { value: picture(name, size) };
      mat.onBeforeCompile = (s, r) => {
        if (own) was.call(mat, s, r); s.uniforms.tSurf = tex;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSurf;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 w = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\n w = instanceMatrix*w;\n#endif\n vSurf = (modelMatrix*w).xyz; }');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSurf; uniform sampler2D tSurf; vec4 surf_; vec3 surfT, surfB;')
          .replace('#include <color_fragment>', `#include <color_fragment>
          { vec3 dx = dFdx(vSurf), dy = dFdy(vSurf), n = abs(cross(dx, dy)); vec2 u, ux, uy; // the face decides from which side the picture is laid on
            if (n.y >= n.x && n.y >= n.z) { u = vSurf.xz; ux = dx.xz; uy = dy.xz; surfT = vec3(1., 0., 0.); surfB = vec3(0., 0., 1.); } else if (n.x > n.z) { u = vSurf.zy; ux = dx.zy; uy = dy.zy; surfT = vec3(0., 0., 1.); surfB = vec3(0., 1., 0.); } else { u = vSurf.xy; ux = dx.xy; uy = dy.xy; surfT = vec3(1., 0., 0.); surfB = vec3(0., 1., 0.); }
            ${turn ? 'u = u.yx; ux = ux.yx; uy = uy.yx; vec3 q = surfT; surfT = surfB; surfB = q;' : ''} surf_ = textureGrad(tSurf, u*${k}, ux*${k}, uy*${k}); diffuseColor.rgb *= surf_.a*1.25; }`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor*mix(1., surf_.b*1.7, ${rough.toFixed(2)}), .04, 1.);`)
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{ vec2 e = (surf_.rg*2. - 1.)*${deep.toFixed(2)}; normal = normalize(normal + (viewMatrix*vec4(surfT*e.x + surfB*e.y, 0.)).xyz); }`);
      };
      const old = own ? key() + was.toString().length : ''; mat.customProgramCacheKey = () => ['surf', name, deep, scale, rough, turn, old].join(); return mat;
    },
  };
})(globalThis.FSH);
