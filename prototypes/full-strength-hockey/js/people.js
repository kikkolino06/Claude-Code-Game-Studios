// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// Everybody you can see up close: the models skinned to the poses of js/anim.js, in their club's
// colours, with faces, moving eyes, visors, hair and sticks. Three levels of detail: close-ups,
// the broadcast view, and a light one used for reflections, shadows and the far bench.
(function (F) {
  const T3 = globalThis.THREE, { M, V, R, B } = F, L = F.Look, NB = 19;
  const D = F.DATA.models;
  // rest pose, turned round: takes a vertex into its bone's own space
  const REST = F.BONES.map(b => { const { o, f } = D.rest[b]; return { r: [f[0], f[3], f[6], f[1], f[4], f[7], f[2], f[5], f[8]], t: V.mul(R.inv(f, o), -1) }; });
  const NECK = (() => { const h = D.rest.head, n = D.rest.neck; return { r: R.mul([n.f[0], n.f[3], n.f[6], n.f[1], n.f[4], n.f[7], n.f[2], n.f[5], n.f[8]], h.f), t: R.inv(n.f, V.sub(h.o, n.o)) }; })();
  const HEAD = { r: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] };
  const I4 = new T3.Matrix4(), hash = n => { const q = Math.sin(n * 127.1 + 11.7) * 43758.5453; return q - Math.floor(q); };

  /** A skeleton whose matrices we write ourselves. */
  class Bones extends T3.Skeleton {
    constructor(n) { super(Array.from({ length: n }, () => new T3.Bone())); this.computeBoneTexture(); }
    update() { this.boneTexture.needsUpdate = true; }
    /** Bone b from a frame f at o; q takes the vertices into it; s is the person's size. */
    put(b, f, o, q, s) {
      const m = this.boneMatrices, k = b * 16, r = q.r, t = q.t;
      for (let c = 0; c < 3; c++) { const x = r[c * 3], y = r[c * 3 + 1], z = r[c * 3 + 2]; m[k + c * 4] = s * (f[0] * x + f[3] * y + f[6] * z); m[k + c * 4 + 1] = s * (f[1] * x + f[4] * y + f[7] * z); m[k + c * 4 + 2] = s * (f[2] * x + f[5] * y + f[8] * z); m[k + c * 4 + 3] = 0; }
      m[k + 12] = o[0] + s * (f[0] * t[0] + f[3] * t[1] + f[6] * t[2]); m[k + 13] = o[1] + s * (f[1] * t[0] + f[4] * t[1] + f[7] * t[2]); m[k + 14] = o[2] + s * (f[2] * t[0] + f[5] * t[1] + f[8] * t[2]); m[k + 15] = 1;
    }
  }

  // ---- heads ------------------------------------------------------------------------------------------------
  const heads = new Map();
  function headGeo(face, lod) {
    const key = face * 3 + lod; if (heads.has(key)) return heads.get(key);
    const h = D.heads, g = new T3.BufferGeometry(), P = L.nums(h.pos[face]), N = L.nums(h.nor[face]), U = L.nums(h.uv), W = L.nums(h.w), pick = lod ? L.nums(h['lod' + lod + 'v']) : null, n = pick ? pick.length : P.length / 3;
    const p = new Float32Array(n * 3), q = new Float32Array(n * 3), u = new Float32Array(n * 2), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const j = pick ? pick[i] : i; for (let c = 0; c < 3; c++) { p[i * 3 + c] = P[j * 3 + c]; q[i * 3 + c] = N[j * 3 + c]; } u[i * 2] = U[j * 2]; u[i * 2 + 1] = U[j * 2 + 1]; si[i * 4 + 1] = 1; sw[i * 4] = W[j]; sw[i * 4 + 1] = 1 - W[j]; }
    g.setAttribute('position', new T3.BufferAttribute(p, 3)); g.setAttribute('normal', new T3.BufferAttribute(q, 3)); g.setAttribute('uv', new T3.BufferAttribute(u, 2));
    g.setAttribute('skinIndex', new T3.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T3.BufferAttribute(sw, 4));
    { const src = L.nums(lod ? h['lod' + lod + 'i'] : h.i), keep = []; for (let i = 0; i < src.length; i += 3) if (Math.max(p[src[i] * 3 + 1], p[src[i + 1] * 3 + 1], p[src[i + 2] * 3 + 1]) > -0.112) keep.push(src[i], src[i + 1], src[i + 2]); g.setIndex(keep); } // the neck ends inside the base layer
    if (!lod) { g.morphAttributes.position = h.expr.concat(F.DATA.lips.shapes).map(e => new T3.BufferAttribute(L.nums(e), 3)); g.morphTargetsRelative = true; }
    g.boundingSphere = new T3.Sphere(new T3.Vector3(), 0.3); heads.set(key, g); return g;
  }
  const part = (d, face) => { const g = new T3.BufferGeometry(), a = Array.isArray(d.p) ? d.p[face] : d.p; g.setAttribute('position', new T3.BufferAttribute(L.nums(a), 3)); g.setAttribute('normal', new T3.BufferAttribute(L.nums(d.n), 3)); g.setIndex(new T3.BufferAttribute(L.nums(d.i), 1)); return g; };
  const parts = new Map(), partGeo = (k, face = 0) => { const q = k + face; if (!parts.has(q)) parts.set(q, part(D[k], face)); return parts.get(q); };

  /** A set of teeth for one mouth: an arch of single teeth in their gums. gap: which front tooth a puck took, or -1. */
  const dentures = new Map(); function denture(face, low, gap) {
    const key = [face, low, gap].join(); if (dentures.has(key)) return dentures.get(key);
    const src = L.nums(D[low ? 'teethL' : 'teethU'].p[face]), P = [], N = [], C = [], I = [], lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < src.length; i++) { lo[i % 3] = Math.min(lo[i % 3], src[i]); hi[i % 3] = Math.max(hi[i % 3], src[i]); }
    const a = low ? 0.0235 : 0.0262, b = 0.040, zf = hi[2] - (low ? 0.0036 : 0.0012), bite = low ? hi[1] - 0.0012 : lo[1] + 0.0004, up = low ? -1 : 1, W = low ? [5.3, 5.8, 6.8, 7, 7.2, 10.5] : [8.6, 6.7, 7.7, 7, 6.8, 10.2], H = low ? [8.6, 8.8, 9.8, 8.4, 7.8, 7.2] : [10.2, 9.0, 10.0, 8.4, 7.8, 7.2], at = t => [a * Math.sin(t), zf - b + b * Math.cos(t)];
    const blob = (c, r, sz, col, pow, seg = 10, ring = 8, bend = 0) => { const s0 = P.length / 3; for (let i = 0; i <= ring; i++) for (let j = 0; j <= seg; j++) { const th = i / ring * Math.PI, ph = j / seg * M.PI2, q = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)], e = q.map(v => Math.sign(v) * Math.pow(Math.abs(v), pow)), x = e[0] * sz[0], y = e[1] * sz[1], z = e[2] * sz[2] - bend * e[0] * e[0]; const n = V.unit(q.map((v, k) => Math.sign(v) * Math.pow(Math.abs(v), 2 - pow) / sz[k])); P.push(c[0] + x * r[0] + z * r[1], c[1] + y, c[2] - x * r[1] + z * r[0]); N.push(n[0] * r[0] + n[2] * r[1], n[1], -n[0] * r[1] + n[2] * r[0]); const k = col.length > 3 ? M.lerp(col[3], 1, M.sat(0.5 - 0.5 * e[1] * up + 0.35)) : 1; C.push(col[0] * k, col[1] * k, col[2] * k * (col.length > 3 ? M.lerp(0.9, 1, k) : 1)); } for (let i = 0; i < ring; i++) for (let j = 0; j < seg; j++) { const u = s0 + i * (seg + 1) + j, v = u + seg + 1; I.push(u, u + 1, v, u + 1, v + 1, v); } };
    for (const side of [1, -1]) { let t = 0; for (let i = 0; i < 6; i++) { const w = W[i] / 1000, sp = Math.hypot(a * Math.cos(t + 0.06), b * Math.sin(t + 0.06)), t1 = t + w / 2 / sp, [x, z] = at(t1), dx = a * Math.cos(t1), dz = -b * Math.sin(t1), l = Math.hypot(dx, dz), h = H[i] / 1000, n = side < 0 ? i + 6 : i, tone = 1 - 0.035 * i - (i === 2 ? 0.04 : 0); t = t1 + w / 2 / Math.hypot(a * Math.cos(t1), b * Math.sin(t1));
      if (!(gap === n || (gap > 5 && gap === n + 6))) blob([side * x, bite + up * h * 0.5 + (i === 1 && !low ? 0.0007 : 0), z - 0.0018], [dx / l, -dz / l * side], [w * 0.492, h * 0.5, i > 2 ? 0.0042 : 0.0030], low ? [0.50 * tone, 0.46 * tone, 0.39 * tone, 0.75] : [0.70 * tone, 0.655 * tone, 0.56 * tone, 0.82], 0.62, 12, 8, 0.0006);
      blob([side * x, bite + up * (h * 0.86 + 0.0022), z - 0.0032], [dx / l, -dz / l * side], [w * 0.60, 0.0042, 0.0046], [0.42, 0.135, 0.13], 0.85, 8, 6); } }
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T3.Float32BufferAttribute(N, 3)); g.setAttribute('color', new T3.Float32BufferAttribute(C, 3)); g.setIndex(I); dentures.set(key, g); return g;
  }

  L.denture = denture;

  // ---- materials -----------------------------------------------------------------------------------------------
  const shared = { time: { value: 0 } };
  /** Cloth that moves, with the wearer's own name and number laid over the club's jersey. */
  function cloth(map, kind, own, cut) {
    const m = new T3.MeshStandardMaterial({ map, normalMap: L.map(kind + '_jersey_n'), aoMap: L.map(kind + '_jersey_ao'), aoMapIntensity: 1, roughness: 0.86, metalness: 0, side: T3.DoubleSide, envMapIntensity: 1 });
    m.normalScale.set(1, 1);
    const u = (m.userData.u = { uTime: shared.time, uWind: { value: new T3.Vector3() }, tNum: { value: own ? own.tex : null }, uCell: { value: own ? own.cell : new T3.Vector4() }, cNum: { value: new T3.Color(own ? own.num : '#fff') }, cEdge: { value: new T3.Color(own ? own.edge : '#000') }, uBand: { value: cut ? cut.bands : Array.from({ length: 8 }, () => new T3.Vector4(9, 0, 0, 0)) }, uStripe: { value: [new T3.Color(cut ? cut.trim : '#101113'), new T3.Color(cut ? cut.line : '#101113')] }, uWave: { value: cut ? cut.wave : 0 }, uYoke: { value: cut ? cut.yoke : 0 }, uBare: { value: 0 } });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uWind; attribute vec4 rim; varying vec4 vRim; varying vec3 vRest;').replace('#include <begin_vertex>', `#include <begin_vertex>
        vRim = rim; vRest = position;
        if (rim.w < .5) { float hem = smoothstep(.36,.0,rim.y), slv = smoothstep(.34,.10,rim.z), k = hem + slv*.8, a = uWind.y;
          transformed += objectNormal*(.012*hem + .004*slv);
          float w = sin(uv.x*31.+uTime*13.+uWind.z)*.55 + sin(uv.x*57.-uv.y*22.-uTime*19.)*.45;
          transformed += objectNormal*(k*a*w); transformed.z -= k*uWind.x*(.6+.4*sin(uTime*9.+uv.x*19.+uWind.z)); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec4 vRim; varying vec3 vRest; uniform vec4 uBand[8]; uniform vec3 uStripe[2]; uniform float uWave, uYoke, uBare;
        float stripe(float d, float a, float w){ float e = fwidth(d)*.7 + 1e-5; return smoothstep(a-e, a+e, d)*(1.-smoothstep(a+w-e, a+w+e, d)); }
        ${own ? 'uniform sampler2D tNum; uniform vec4 uCell; uniform vec3 cNum, cEdge;\nvoid decal(vec2 q, inout vec4 c){ vec2 e = clamp(q, .012, .988); vec4 t = texture2D(tNum, uCell.xy + e*uCell.zw); c.rgb = mix(c.rgb, cEdge, t.g); c.rgb = mix(c.rgb, cNum, t.r); }' : ''}`).replace('#include <map_fragment>', `#include <map_fragment>
        { vec2 p = vMapUv; bool arm = p.y < .38; if (uBare > .5 && (!arm || vRim.z > .26)) discard; // seen from inside the helmet: sleeves only
          ${kind === 'goalie' ? 'if (arm && vRim.z < .10) discard;' : ''}
          float low = vRim.y + uWave*sin(atan(vRest.x, vRest.z)*15.); // the flank is cut in one piece with the sleeve: waist stripes run on across it
          for (int i = 0; i < 8; i++) { vec4 b = uBand[i]; float d = b.w > .5 ? vRim.z : low; diffuseColor.rgb = mix(diffuseColor.rgb, uStripe[b.z > .5 ? 1 : 0], stripe(d, b.x, b.y)); }
          ${own ? `if (!arm) { if (p.x > .5) decal(vec2((p.x-.75)*1.30/.46+.5, (p.y-.688)*1.60/.40+.5), diffuseColor); }
          else { float cx = p.x < .5 ? .25 : .75; vec2 q = vec2((p.x-cx)*1.8/.200+.5, (p.y-.262)*2.33/.145+.5); q.y = q.y*.70; if (q.y < .70) decal(q, diffuseColor); }` : ''}
          if (uYoke > .5) { vec3 q = vRest - vec3(0., 1.42, .10); q.x = abs(q.x); // shoulders: a point, a round yoke or a single line
            float y = uYoke < 1.5 ? q.x*.62 - q.y*1.25 + abs(q.z)*.25 : uYoke < 2.5 ? length(q*vec3(.80,1.25,.75)) : q.x*.35 - q.y*1.15, lim = uYoke < 1.5 ? .150 : uYoke < 2.5 ? .165 : .125, e = fwidth(y)*.7 + 1e-5;
            if (uYoke < 2.5) { diffuseColor.rgb = mix(diffuseColor.rgb, uStripe[uYoke < 1.5 ? 1 : 0], 1.-smoothstep(lim-e, lim+e, y)); }
            diffuseColor.rgb = mix(diffuseColor.rgb, uStripe[uYoke < 1.5 || uYoke > 2.5 ? 0 : 1], stripe(y, lim, uYoke > 2.5 ? .020 : .013)); }
          float col = vRim.x, e = fwidth(col)*.7 + 1e-5; diffuseColor.rgb = mix(diffuseColor.rgb, uStripe[0], 1.-smoothstep(.026-e, .026+e, col));
          float edge = min(arm ? min(vRim.y, vRim.z) : min(vRim.y, vRim.x), 1.); diffuseColor.rgb *= 1.-.35*(1.-smoothstep(.002, .006, edge)) - .18*stripe(edge, .020, .002);
          if (vRim.w > .5) diffuseColor.rgb = vec3(.012,.013,.016); if (inside < 0.) diffuseColor.rgb *= .30; }`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float inside = gl_FrontFacing || dot(normalize(vNormal), normalize(vViewPosition)) > .12 ? 1. : -1.; // a pinched fold is still the outside of the shirt`)
        .replace('#include <normal_fragment_begin>', T3.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', 'inside'))
        .replace('#include <normal_fragment_maps>', T3.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'float pressed = smoothstep(.16, .40, vRim.y); mapN.xy *= normalScale*mix(.10, 1., pressed);')) // the lower half was ironed: the old creases go with it
        .replace('#include <aomap_fragment>', T3.ShaderChunk.aomap_fragment.replace(/float ambientOcclusion = ([^;]+);/, 'float ambientOcclusion = mix(.92, $1, smoothstep(.16, .40, vRim.y));'));
    };
    m.customProgramCacheKey = () => 'cloth' + (own ? 1 : 0) + kind;
    return m;
  }
  function gear(map, kind, mask, bare) {
    const orm = L.surf(kind), m = new T3.MeshStandardMaterial({ map, normalMap: L.map(kind + '_gear_n'), aoMap: L.map(kind + '_gear_ao'), roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, envMapIntensity: 1 });
    // the pants draw in where the jersey hangs over them, so they never show through it
    const own = kind === 'goalie' && mask, hat = kind === 'goalie' ? -1 : D[kind + '_parts'].indexOf('helmet'), HEAD_O = D.rest.head.o, u = (m.userData.u = { tMask: { value: own ? mask.tex : null }, uCoat: { value: own ? mask.coat : new T3.Vector3() }, uCage: { value: own ? mask.cage : new T3.Color() } });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float part; varying float vPart; varying vec3 vMaskAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = part; vMaskAt = position;\nif (part < .5) transformed -= objectNormal*(.040*smoothstep(.74,.86,position.y));' + (bare ? `\nif (part < .5 || part == ${hat < 0 ? 14 : hat}. || part > ${hat < 0 ? 13 : hat}.) transformed *= 0.;` : ''));
      if (own) s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying float vPart; varying vec3 vMaskAt; uniform sampler2D tMask; uniform vec3 uCoat, uCage; float shellK = 0., cageK = 0., spark = 0.;
        float flakeH(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7)))*43758.5453); }`).replace('#include <map_fragment>', `#include <map_fragment>
        if (vPart > 13.5) { if (vPart < 14.5) {
          float zoneA = texture2D(map, vMapUv).a; shellK = 1. - smoothstep(.80, .97, zoneA);
          vec3 d = normalize((vMaskAt - vec3(${F.MASK_C.join()}))/vec3(${F.MASK_R.join()})); float e = asin(clamp(d.y, -1., 1.))/3.14159265 + .5, u0 = atan(d.x, d.z)/6.2831853 + .5, u1 = fract(u0 + .5) + .5; // two ways round, so the seam at the back never shows
          vec3 art = texture2D(tMask, vec2(fwidth(u0) <= fwidth(u1) + .001 ? u0 : u1, e)).rgb; diffuseColor.rgb = mix(diffuseColor.rgb, art, shellK);
          if (uCoat.z > 0.) { float h = flakeH(floor(vMaskAt*2200.)); spark = shellK*uCoat.z*smoothstep(.72, 1., h)*smoothstep(.004, .0008, length(fwidth(vMaskAt))); diffuseColor.rgb += spark*(.10 + .55*art); }
        } else { cageK = 1.; diffuseColor.rgb = uCage; } }`).replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, uCoat.x*(1. - .5*spark), shellK); metalnessFactor = mix(metalnessFactor, min(1., uCoat.y + spark*.25), shellK);`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(mix(normal, nonPerturbedNormal, shellK*.88)); // a lacquered shell is smooth`);
      else if (hat >= 0) { // the helmet: light runs over its true form, and the vents, seam and ridge are drawn where they are cut
        const form = `vec3 hq = P - vec3(${HEAD_O.map(v => v.toFixed(5)).join()}); vec3 hc = hq - vec3(0., .060, .012);`;
        s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          if (abs(part - ${hat}.) < .5) { vec3 P = position; ${form} if (length(hc/vec3(.1000,.1155,.1220)) > 1.) { vec3 A = vec3(.1045,.1230,.1275), a = hc - vec3(0.,.004,-.002), C = vec3(.094,.088,.082), c = hc - vec3(0.,-.016,-.050); float da = (length(a/A) - 1.)*.115, dc = (length(c/C) - 1.)*.088; objectNormal = normalize(mix(normalize(a/(A*A)), normalize(c/(C*C)), smoothstep(-.02, .02, da - dc))); } }`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          varying float vPart; varying vec3 vMaskAt; float shellK = 0., vent = 0., hatH = 0.;
          float slot(vec3 q, float x, float z, float l) { float a = max(abs(q.z - z) - l, 0.), b = (abs(q.x) - x)/.85; return sqrt(a*a + b*b); }`).replace('#include <map_fragment>', `#include <map_fragment>
          if (abs(vPart - ${hat}.) < .5) { vec3 P = vMaskAt; ${form} shellK = smoothstep(1., 1.012, length(hc/vec3(.0985,.1140,.1205)));
            float d = 1., ax = abs(hq.x); if (hq.y > .062) { d = min(d, slot(hq, .024, .070, .020)); d = min(d, slot(hq, .024, .012, .020)); d = min(d, slot(hq, .024, -.055, .022)); d = min(d, slot(hq, .066, .058, .015)); d = min(d, slot(hq, .070, -.030, .018)); d = min(d, slot(hq, .058, -.088, .014)); }
            float e = fwidth(d)*.6 + 1e-5; vent = 1. - smoothstep(.0052 - e, .0052 + e, d); hatH = .0016*smoothstep(.0046, .0110, d);
            hatH += .0024*exp(-pow(ax/.016, 2.))*smoothstep(.09, .13, hq.y); float seam = abs(hq.z + .006 + .25*(ax - .05)); hatH -= .0014*exp(-pow(seam/.0016, 2.))*smoothstep(.03, .05, hq.y); hatH -= .0020*exp(-pow((ax - .046 - .10*clamp(-hq.z, 0., .1))/.0040, 2.))*smoothstep(.09, .115, hq.y);
            diffuseColor.rgb *= 1. - .35*shellK*exp(-pow(seam/.0010, 2.))*smoothstep(.03, .05, hq.y); vent = max(vent, (1. - shellK)*step(.062, hq.y)*step(d, .0085)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.010), vent); shellK = max(shellK, vent); }`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = mix(roughnessFactor, .24, shellK*(1. - vent)); roughnessFactor = mix(roughnessFactor, .95, vent);`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          if (shellK > 0.) { vec3 N = normalize(nonPerturbedNormal), sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, N), r2 = cross(N, sx); float det = dot(sx, r1), hx = dFdx(hatH), hy = dFdy(hatH), far = smoothstep(.0035, .0008, length(fwidth(vMaskAt))); vec3 g = sign(det)*(hx*r1 + hy*r2)*far*(1. - vent); g *= min(1., .55*abs(det)/max(length(g), 1e-12)); normal = normalize(mix(normal, normalize(abs(det)*N - g), shellK)); }`)
          .replace('#include <aomap_fragment>', T3.ShaderChunk.aomap_fragment.replace(/float ambientOcclusion = ([^;]+);/, 'float ambientOcclusion = mix($1, vent > .5 ? .35 : 1., shellK);'));
      }
    };
    if (!bare) m.userData.bare = () => m.userData.own1 || (m.userData.own1 = gear(m.map, kind, mask, true)); // the wearer's own view of it: gloves and skates
    m.customProgramCacheKey = () => 'gear' + (own ? 1 : 0) + hat + (bare ? 'b' : ''); return m;
  }
  const surf = new Map(); L.surf = kind => { if (!surf.has(kind)) surf.set(kind, L.tex(L.gearSurf(kind, 2))); return surf.get(kind); };
  const skins = new Map();
  /** Skin: light that has been under the surface comes back red at the edge of a shadow. */
  function skin(face) {
    if (skins.has(face)) return skins.get(face);
    const m = new T3.MeshStandardMaterial({ map: L.map('face_' + face, { color: true }), bumpMap: L.map('bump_' + face), bumpScale: 1.6, roughness: 0.50, metalness: 0, envMapIntensity: 1 });
    // sweat: a film over the forehead, nose and upper lip, with beads that catch the lamps
    m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      float bead(vec2 p) { vec2 i = floor(p), f = fract(p) - .5; float h = fract(sin(dot(i, vec2(127.1, 311.7)))*43758.5453), g = fract(h*57.31); vec2 o = vec2(h, g)*.5 - .25; return step(.62, g)*smoothstep(.22, .05, length(f - o)); }`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      { vec2 q = vMapUv; float lum = dot(diffuseColor.rgb, vec3(.33)), film = .5 + .5*sin(q.x*19. + sin(q.y*13.)*1.7)*sin(q.y*23.); roughnessFactor = mix(.54, .36, film); float b = max(bead(q*150.), bead(q*230. + 7.)); roughnessFactor = mix(roughnessFactor, .10, b*.8); }`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      { float n = dot(geometryNormal, directionalLights[0].direction), w = saturate((n+.45)/1.45) - saturate(n); reflectedLight.directDiffuse += diffuseColor.rgb*vec3(.34,.09,.05)*w*directionalLights[0].color; }
      #endif`); };
    m.customProgramCacheKey = () => 'skin2'; skins.set(face, m); return m;
  }
  const eyeMat = () => {
    const m = new T3.MeshStandardMaterial({ color: '#fff', roughness: 0.06, metalness: 0, envMapIntensity: 1.2 });
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vEye;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEye = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vEye;').replace('#include <color_fragment>', `
        { vec3 iris = vColor.rgb; float r = length(vEye.xy), a = atan(vEye.y, vEye.x); vec3 c = mix(vec3(.80,.77,.74), vec3(.62,.36,.32), smoothstep(.62,1.,r)*.6);
          float f = .75 + .25*sin(a*23.+sin(a*7.)*2.)*sin(r*30.); vec3 i = iris*mix(1.35,.7,smoothstep(.2,.45,r))*f; i = mix(i, vec3(.02), smoothstep(.40,.47,r)*.85); i = mix(vec3(.004), i, smoothstep(.17,.20,r));
          if (vEye.z > 0.) c = mix(i, c, smoothstep(.455,.49,r)); diffuseColor.rgb = c * mix(.45, 1., smoothstep(.55, -.1, vEye.y)); }`);
    };
    return m;
  };

  // ---- one person -------------------------------------------------------------------------------------------------
  const MAIN = 1, LIGHT = 2; // layers: what the camera sees; what the ice and the shadows see
  F.LAYER = { MAIN, LIGHT };
  class Rig {
    constructor(world, info, kind, mats, key) {
      this.info = info; this.kind = kind; this.key = key; this.world = world; this.shown = false; this.lod = -1;
      this.body = new Bones(NB); this.neck = new Bones(2); this.mats = mats; this.group = new T3.Group(); this.group.matrixAutoUpdate = false; this.ball = new T3.Sphere(new T3.Vector3(), 1.35);
      const mesh = (geo, mat, skel, layer, cast) => { const q = new T3.SkinnedMesh(geo, mat); q.bindMode = T3.DetachedBindMode; q.bind(skel, I4); q.matrixAutoUpdate = false; q.boundingSphere = this.ball; q.layers.set(layer); q.castShadow = cast; q.receiveShadow = layer === MAIN; this.group.add(q); return q; };
      const g = n => L.geo(kind + n);
      this.a = [mesh(L.clothGeo(kind, 1), mats.cloth, this.body, MAIN), mesh(g('_gear1'), mats.gear, this.body, MAIN), mesh(headGeo(info.face, 1), mats.skin, this.neck, MAIN)];
      this.b = [mesh(L.clothGeo(kind, 2), mats.cloth, this.body, LIGHT, true), mesh(g('_gear2'), mats.gear, this.body, LIGHT, true), mesh(headGeo(info.face, 2), mats.skin, this.neck, LIGHT, true)];
      this.visor = kind !== 'goalie' && (kind === 'official' || hash(info.num * 3.3 + info.face) < 0.88); this.hair = D.looks.flow[info.face] === 1;
      this.deck = Math.floor(hash(info.num * 1.7 + (info.team || 0) * 9.1) * L.DECKS); this.phase = hash(info.num + 0.5) * 6.28;
      this.eyeCol = new T3.Color().setRGB(...D.looks.eye[info.face].map(v => v / 255), T3.SRGBColorSpace); this.hairCol = new T3.Color().setRGB(...D.looks.hair[info.face].map(v => v / 255), T3.SRGBColorSpace);
      this.head = new T3.Matrix4(); this.teeth = null; world.scene.add(this.group); this.group.visible = false;
    }
    /** px: how tall he stands on screen, in pixels. */
    detail(px) {
      const lod = px > 300 ? 0 : px > 70 ? 1 : 2; if (lod === this.lod) return; this.lod = lod;
      const g = n => L.geo(this.kind + n + lod); this.a[0].geometry = L.clothGeo(this.kind, lod); this.a[1].geometry = g('_gear'); const h = this.a[2]; h.geometry = headGeo(this.info.face, lod); h.updateMorphTargets(); if (lod) h.morphTargetInfluences = undefined;
      if (lod === 0 && !this.teeth && this.kind !== 'goalie') { this.teeth = ['teethU', 'teethL', 'tongue'].map((k, i) => { const lost = (this.info.num * 7 + this.info.face * 3) % 11, m = new T3.Mesh(i === 2 ? partGeo(k, this.info.face) : denture(this.info.face, i === 1, i ? -1 : lost === 0 ? 0 : lost === 3 ? 7 : lost === 6 ? 1 : -1), this.world.mats[i === 2 ? 'tongue' : 'teeth']); m.matrixAutoUpdate = false; m.layers.set(MAIN); m.frustumCulled = false; this.group.add(m); return m; }); }
      if (this.teeth) for (const m of this.teeth) m.visible = lod === 0;
    }
    /** A small cut on the cheekbone, on the side he was hit. */
    bruise(mark) {
      const side = this.lod === 0 && this.kind !== 'goalie' && mark ? mark : 0; if (!side && !this.cut) return;
      if (side && !this.cut) { const h = D.heads, P = L.nums(h.pos[this.info.face]), e = h.eye[this.info.face][0]; let b = 9, at = null; for (let i = 0; i < P.length; i += 3) if (P[i + 2] > 0.03) { const d = Math.hypot(P[i] - 0.043, P[i + 1] - (e[1] - 0.030)) - P[i + 2] * 0.05; if (d < b) { b = d; at = [P[i], P[i + 1], P[i + 2]]; } } this.cut = new T3.Mesh(this.world.cutGeo || (this.world.cutGeo = new T3.SphereGeometry(1, 10, 6)), this.world.mats.cut); this.cut.matrixAutoUpdate = false; this.cut.layers.set(MAIN); this.cut.frustumCulled = false; this.cut.at = at; this.group.add(this.cut); }
      if (this.cut) { this.cut.visible = !!side; this.cut.side = side; }
    }
    /** Take up a pose from F.between(). */
    set(q) {
      const { o, f } = q.bones, s = q.size, r = q.root.p, at = i => (s === 1 ? o[i] : [r[0] + (o[i][0] - r[0]) * s, r[1] + (o[i][1] - r[1]) * s, r[2] + (o[i][2] - r[2]) * s]);
      for (let i = 0; i < NB; i++) this.body.put(i, f[i], at(i), REST[i], s);
      const h = at(B.head), hf = f[B.head]; this.neck.put(0, hf, h, HEAD, s); this.neck.put(1, f[B.neck], at(B.neck), NECK, s);
      this.head.set(hf[0] * s, hf[3] * s, hf[6] * s, h[0], hf[1] * s, hf[4] * s, hf[7] * s, h[1], hf[2] * s, hf[5] * s, hf[8] * s, h[2], 0, 0, 0, 1);
      const c = at(B.spine); this.ball.center.set(c[0], c[1], c[2]);
      if (this.lod === 0) {
        const m = this.a[2].morphTargetInfluences, e = q.face; if (m) for (let i = 0; i < 7; i++) m[i] = i === 3 ? e[3] * (1 - 0.45 * e[2]) : e[i]; if (m) for (let i = 7; i < m.length; i++) m[i] = q.lips ? q.lips[i - 7] || 0 : 0;
        if (this.teeth) { const l = q.lips, out = l ? l[0] + l[1] : 0, open = Math.max(0, e[2] - (l ? l[2] * 0.6 : 0)), shut = 1 - M.sat(open * 2.6 - 0.22 + e[3] * 0.25); for (let i = 0; i < 3; i++) { const t = this.teeth[i].matrix; this.teeth[i].visible = shut < 0.9; t.copy(this.head).multiply(J2.makeTranslation(0, i ? -0.0025 * shut : 0.0025 * shut - 0.0095 * M.sat(open * 1.5) - 0.0025 * e[3], -0.0085 * shut - 0.002 - 0.004 * out)); if (i) t.multiply(J.makeRotationX(open * 0.20)).multiply(J2.makeTranslation(0, -open * 0.013 - (i === 2 ? open * 0.004 : 0), -open * 0.006 - (i === 2 ? 0.006 : 0))); this.teeth[i].matrixWorld.copy(t); } }
      }
      if (this.cut && this.cut.visible) { const c = this.cut.at, m = this.cut.matrix; m.copy(this.head).multiply(J2.makeTranslation(c[0] * this.cut.side, c[1], c[2] - 0.0006)).multiply(J.makeRotationZ(this.cut.side * 0.5)).multiply(Q1.makeScale(0.0085, 0.0017, 0.0018)); this.cut.matrixWorld.copy(m); }
      const u = this.mats.cloth.userData.u, sp = q.speed || 0; u.uWind.value.set(0.004 * sp * (q.kindBack ? -0.5 : 1), 0.0022 + 0.0011 * sp, this.phase);
    }
    show(on) { if (on !== this.shown) { this.shown = on; this.group.visible = on; } }
    dispose() { this.world.scene.remove(this.group); this.body.dispose(); this.neck.dispose(); this.mats.cloth.dispose(); }
  }
  const J = new T3.Matrix4(), J2 = new T3.Matrix4(), Q1 = new T3.Matrix4(), E1 = new T3.Euler(), V1 = new T3.Vector3();

  // ---- everybody ------------------------------------------------------------------------------------------------------
  const CAP = 64;
  F.People = class {
    constructor(scene, quality) {
      this.scene = scene; this.rigs = new Map(); this.q = quality; this.tex = []; this.time = 0;
      this.mats = {
        teeth: new T3.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, side: T3.DoubleSide }), cut: new T3.MeshStandardMaterial({ color: '#6d120f', roughness: 0.25 }), tongue: new T3.MeshStandardMaterial({ color: '#8e3b3a', roughness: 0.45 }),
        eye: eyeMat(), hair: new T3.MeshStandardMaterial({ color: '#fff', roughness: 0.55, side: T3.DoubleSide }),
        visor: new T3.MeshStandardMaterial({ color: '#0d1418', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16, side: T3.DoubleSide, envMapIntensity: 0.55, depthWrite: false, blending: T3.CustomBlending, blendSrc: T3.OneFactor, blendDst: T3.OneMinusSrcAlphaFactor }),
      };
      const inst = (geo, mat, cast, n = CAP) => { const m = new T3.InstancedMesh(geo, mat, n); m.count = 0; m.frustumCulled = false; m.castShadow = !!cast; m.receiveShadow = !!cast; m.instanceMatrix.setUsage(T3.DynamicDrawUsage); scene.add(m); return m; };
      const ball = new T3.SphereGeometry(1, 20, 14); this.eyes = inst(ball, this.mats.eye, false, CAP * 2); this.eyes.setColorAt(0, new T3.Color(1, 1, 1));
      this.hair = inst(partGeo('hair'), this.mats.hair); this.hair.setColorAt(0, new T3.Color(1, 1, 1)); this.visors = inst(partGeo('visor'), this.mats.visor); this.visors.renderOrder = 5; this.visors.layers.set(MAIN); this.eyes.layers.set(MAIN);
      this.sticks = {};
      for (const g of ['skater', 'goalie']) {
        const mat = new T3.MeshStandardMaterial({ map: L.stickTex(g === 'goalie'), roughness: 0.42, metalness: 0.05 });
        mat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float deck;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv.x = (deck + .04 + .92*fract(vMapUv.x))/${L.DECKS.toFixed(1)};`); };
        for (const h of [1, -1]) for (const l of [0, 1]) { const n = `stick_${g}${l}`, geo = (h > 0 ? L.geo(n) : L.flip(n)).clone(); geo.setAttribute('deck', new T3.InstancedBufferAttribute(new Float32Array(CAP), 1)); this.sticks[g + h + l] = inst(geo, mat, true); }
      }
    }
    /** One goalie's pads, gloves and mask: his own paint, fresh from the shop. */
    goalieGear(T, i, kit, step, keep) {
      if (!this.shop) this.shop = new F.Paint(this.r); const m = F.custom.mask(T, i), k = T.key + i; let q = this.masks.get(k); if (!q) this.masks.set(k, (q = { rt: this.shop.target(Math.max(1024, this.q.tex)), coat: new T3.Vector3(), cage: new T3.Color() }));
      this.repaint(T, i, m); return (q.gear = gear(keep(L.gearColor('goalie', kit, step, F.custom.gear(T, i))), 'goalie', { tex: q.rt.texture, coat: q.coat, cage: q.cage }));
    }
    /** The mask was changed: lay the paint again. */
    repaint(T, i, m) { const q = this.masks && this.masks.get(T.key + i); if (!q) return; this.shop.paint(q.rt, m, T); const f = F.FINISH[m.finish] || F.FINISH.gloss; q.coat.set(f[1], f[2], f[3]); q.cage.set(m.cage || '#d5dbe0'); }
    /** New colours on his pads and gloves. */
    regear(T, i, kit) { const q = this.masks && this.masks.get(T.key + i); if (!q || !q.gear) return; const t = L.tex(L.gearColor('goalie', kit, 2, F.custom.gear(T, i)), { color: true }), old = q.gear.map; q.gear.map = t; this.tex = this.tex.filter(x => x !== old); old.dispose(); this.tex.push(t); }
    /** Dress both clubs and the officials for a match. */
    cast(match) {
      for (const r of this.rigs.values()) r.dispose(); this.rigs.clear(); for (const t of this.tex) t.dispose(); this.tex = [];
      const size = this.q.tex, keep = c => { const t = L.tex(c, { color: true }); this.tex.push(t); return t; };
      this.kits = match.club.map((c, t) => { const T = F.TEAMS[c]; return t ? T.away : T.home; });
      match.club.forEach((c, t) => {
        const T = F.TEAMS[c], kit = this.kits[t], cut = L.bands(T, kit), jersey = keep(L.jersey(T, kit, size)), num = L.tex(L.numbers(T.all, size)); num.generateMipmaps = true; this.tex.push(num);
        const gearS = gear(keep(L.gearColor('skater', kit, size > 1024 ? 1 : 2)), 'skater'), step = size > 1024 ? 1 : 2; this.masks = this.masks || new Map();
        T.all.forEach((info, i) => {
          const kind = info.pos === 'G' ? 'goalie' : 'skater', own = { tex: num, cell: new T3.Vector4((i % 4) / 4, 1 - (Math.floor(i / 4) + 1) / 5, 1 / 4, 1 / 5), num: kit.number, edge: kit.edge };
          const key = t * 100 + info.num, gi = T.G.indexOf(info); this.rigs.set(key, new Rig(this, info, kind, { cloth: cloth(jersey, kind, own, cut), gear: kind === 'goalie' ? this.goalieGear(T, gi, kit, step, keep) : gearS, skin: skin(info.face) }, key));
        });
      });
      const st = keep(L.stripes(1024)), og = gear(keep(L.gearColor('official', null, 2)), 'official');
      for (let i = 0; i < 4; i++) { const info = F.officialInfo(i); this.rigs.set(900 + i, new Rig(this, info, 'official', { cloth: cloth(st, 'official', null), gear: og, skin: skin(info.face) }, 900 + i)); }
    }
    begin(camera, height, dt) { this.time += dt; shared.time.value = this.time; this.cam = camera; this.k = height / (2 * Math.tan(camera.fov * Math.PI / 360)); this.nEye = this.nHair = this.nVisor = 0; this.left = new Set(this.rigs.keys()); for (const k in this.sticks) this.sticks[k].count = 0; }
    /** Draw one person this frame. hide: no head or visor (his own eyes are the camera). */
    draw(q, hide) {
      const r = this.rigs.get(q.key); if (!r) return null; this.left.delete(q.key);
      const c = this.cam.position, d = Math.max(0.3, Math.hypot(c.x - q.x, c.y - 1, c.z - q.z)), px = 1.85 / d * this.k * this.q.detail;
      r.show(true); r.detail(px); r.bruise(q.who && q.who.mark); r.set(q); r.a[2].visible = !hide; r.mats.cloth.userData.u.uBare.value = hide ? 1 : 0; r.a[1].material = hide ? r.mats.gear.userData.bare() : r.mats.gear;
      if (!hide && px > 60) {
        const e = D.heads.eye[r.info.face], er = D.heads.eyeR[r.info.face];
        for (let i = 0; i < 2; i++) { E1.set(q.eye[1], q.eye[0], 0, 'YXZ'); J.makeRotationFromEuler(E1); J.setPosition(e[i][0], e[i][1], e[i][2]); J.scale(V1.setScalar(er[i])); Q1.multiplyMatrices(r.head, J); this.eyes.setMatrixAt(this.nEye, Q1); this.eyes.setColorAt(this.nEye++, r.eyeCol); }
        if (r.visor) this.visors.setMatrixAt(this.nVisor++, r.head);
        if (r.hair) { this.hair.setMatrixAt(this.nHair, r.head); this.hair.setColorAt(this.nHair++, r.hairCol); }
      }
      if (q.stick) { const { o, f } = q.stick, m = this.sticks[(r.kind === 'goalie' ? 'goalie' : 'skater') + (r.info.hand > 0 ? 1 : -1) + (px > 300 ? 0 : 1)]; if (m.count < CAP) { J.set(f[0], f[3], f[6], o[0], f[1], f[4], f[7], o[1], f[2], f[5], f[8], o[2], 0, 0, 0, 1); m.setMatrixAt(m.count, J); m.geometry.attributes.deck.setX(m.count, r.deck); m.count++; } }
      return r;
    }
    end() {
      for (const k of this.left) this.rigs.get(k).show(false);
      const up = (m, n) => { m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; };
      up(this.eyes, this.nEye); up(this.visors, this.nVisor); up(this.hair, this.nHair);
      for (const k in this.sticks) { const m = this.sticks[k]; m.instanceMatrix.needsUpdate = true; m.geometry.attributes.deck.needsUpdate = true; m.visible = m.count > 0; }
    }
  };
})(globalThis.FSH);
