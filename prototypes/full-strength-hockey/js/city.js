// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// The arena from outside, at dusk, with its city round it: everything is worked out from a seed, no
// pictures. Blocks of towers with lit windows, streets with traffic, a harbour, snow in the air and
// the bowl of the arena on its square, glowing in the home club's colours. Only the opening uses it;
// it stands far below the rink, where no other camera ever looks.
(function (F) {
  const T3 = globalThis.THREE, { M } = F, L = F.Look;
  const Y = (F.CITY_Y = -3000), GLSL = `
    float h1(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
    float n1(vec2 p){ vec2 i = floor(p), f = fract(p); f *= f*(3. - 2.*f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + 1.), f.x), f.y); }
    const vec3 HAZE = vec3(.105, .100, .155);
    vec3 far(vec3 c, float d, float y){ float k = 1. - exp(-d*.00072*exp(-max(y, 0.)*.0035)); return mix(c, HAZE + vec3(.10, .045, .010)*exp(-max(y, 0.)*.02), k); }`;
  const BLOCK = 92, ROAD = 22, N = 15; // metres from street to street, width of a street, blocks each way

  /** Boxes with windows. aSeed: a number per building; aHalf: its half size; everything else is decided in the shader. */
  function towers(r) {
    const list = [], add = (x, z, w, d, y0, h, s) => list.push({ x, z, w, d, y0, h, s });
    for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) {
      if (Math.abs(i) <= 1 && Math.abs(j) <= 1) continue; const X = i * BLOCK, Z = j * BLOCK; if (Z > 5.4 * BLOCK) continue; // the square with the arena, and the water
      if (Math.abs(i) <= 1 && j === 2) continue; const low_ = Math.abs(i) <= 2 && j > 1, far = Math.hypot(i, j), core = Math.exp(-Math.pow(Math.hypot(i + 3.5, j + 5.5) / 4.2, 2)), low = Math.exp(-Math.pow(far / 3.0, 2)); // the high towers stand behind the arena
      const k = r() < 0.16 + core * 0.25 ? 1 : r() < 0.5 ? 2 : 4, S = (BLOCK - ROAD) / 2; if (r() < 0.05 && core < 0.3) continue; // a park here and there
      for (let q = 0; q < k; q++) {
        const cx = k === 1 ? 0 : k === 2 ? (q ? 1 : -1) * S * 0.52 : (q % 2 ? 1 : -1) * S * 0.52, cz = k === 4 ? (q > 1 ? 1 : -1) * S * 0.52 : 0, w = (k === 1 ? S * r.range(0.55, 0.85) : S * r.range(0.36, 0.47)), d = (k === 4 ? S * r.range(0.36, 0.47) : S * r.range(0.55, 0.92)), s = r() * 100;
        const h = (14 + r() * 26 + core * (60 + r() * 190) + (r() < 0.06 ? 70 : 0)) * (1 - low * 0.45) * (low_ ? 0.42 : 1);
        if (h > 90 && r() < 0.75) { const a = h * r.range(0.45, 0.7), t = r.range(0.62, 0.8); add(X + cx, Z + cz, w, d, 0, a, s); add(X + cx, Z + cz, w * t, d * t, a, h - a, s + 0.3); if (r() < 0.5) add(X + cx, Z + cz, w * t * 0.45, d * t * 0.45, h, h * 0.14, s + 0.6); add(X + cx, Z + cz, 0.7, 0.7, h, 24 + r() * 20, -1); } else add(X + cx, Z + cz, w, d, 0, h, s);
        if (h < 90 && r() < 0.7) add(X + cx + w * r.range(-0.4, 0.4), Z + cz + d * r.range(-0.4, 0.4), 3 + r() * 2, 2.5 + r() * 2, h, 3.2, -2);
      }
    }
    const g = new T3.BoxGeometry(2, 1, 2), a = new Float32Array(list.length * 4), m = new T3.InstancedMesh(g, new T3.ShaderMaterial({
      vertexShader: `attribute vec4 aB; varying vec3 vP, vN; varying vec4 vB; void main(){ vB = aB; vN = normal; vec4 w = instanceMatrix*vec4(position + vec3(0., .5, 0.), 1.); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*modelMatrix*w; }`,
      fragmentShader: `varying vec3 vP, vN; varying vec4 vB; uniform vec3 uEye; uniform float uT; ${GLSL}
        void main(){
          float s = vB.x, d = length(vP - uEye); vec3 c; bool top = vN.y > .5;
          float lit = dot(vN, normalize(vec3(-.45, .35, -.82)))*.5 + .5; vec3 wall = mix(vec3(.055, .060, .078), vec3(.115, .082, .070), h1(vec2(s, 3.)))*(.35 + .9*lit);
          float base = exp(-max(vP.y, 0.)/14.); wall += vec3(1., .62, .30)*.085*base*(.6 + .8*n1(vP.xz*.03)); // street light on the lower floors
          if (s < -1.5) c = wall*.8; else if (s < 0.) { c = vec3(.03); float tip = smoothstep(.96, .98, (vP.y - vB.w)/max(vB.z, 1.)); c += vec3(2.4, .10, .05)*tip*(.35 + .65*step(.5, fract(uT*.45 + vB.y))); }
          else if (top) { c = vec3(.030, .032, .040) + .05*vec3(.9, .95, 1.1)*n1(vP.xz*.22); }                         // roofs with a little snow
          else {
            float u = abs(vN.x) > .5 ? vP.z : vP.x, kind = h1(vec2(s, 7.)), wide = kind < .35 ? 1.6 : kind < .7 ? 3.0 : 5.5, tall = kind < .7 ? 3.4 : 3.8;
            vec2 q = vec2(u/wide, vP.y/tall), id = floor(q), f = fract(q); vec2 px = fwidth(q);
            float room = h1(id + floor(s*7.) + (abs(vN.x) > .5 ? 31. : 0.)), floor_ = h1(vec2(id.y, s*3. + 1.)), on = step(room, .30 + .34*step(.72, floor_)*step(.5, kind) + .12*base);
            vec2 e = kind < .7 ? vec2(.20, .24) : vec2(.05, .16); vec2 b = smoothstep(e - px, e + px, f)*(1. - smoothstep(1. - e - px, 1. - e + px, f)); float pane = b.x*b.y, mush = smoothstep(.35, 1.1, max(px.x, px.y)); pane = mix(pane, (1. - 2.*e.x)*(1. - 2.*e.y), mush); on = mix(on, .36, mush);
            vec3 warm = mix(vec3(1.0, .68, .36), vec3(.80, .90, 1.0), step(.72, h1(vec2(s, 11.) + id*.013))); float bright = mix(.25 + 1.5*pow(h1(id*1.7 + s), 3.), .55, mush);
            vec3 sky = mix(vec3(.16, .11, .15), vec3(.05, .07, .14), clamp(vP.y/160., 0., 1.))*(.4 + .8*lit); // glass gives back the evening
            c = mix(wall, sky*.55, pane*.8) + warm*pane*on*bright*1.05; float crown = smoothstep(vB.w + vB.z - 5., vB.w + vB.z - 4., vP.y)*step(.80, h1(vec2(s, 19.)))*step(60., vB.z); c += crown*mix(vec3(.35, .75, 1.3), vec3(1.3, .55, .25), h1(vec2(s, 23.)));
          }
          gl_FragColor = vec4(far(c, d, vP.y), 1.);
        }`, uniforms: { uEye: { value: new T3.Vector3() }, uT: { value: 0 } } }), list.length);
    const q = new T3.Matrix4(); list.forEach((b, i) => { q.makeScale(b.w, b.h, b.d); q.setPosition(b.x, b.y0, b.z); m.setMatrixAt(i, q); a.set([b.s, b.x * 0.01, b.h, b.y0], i * 4); }); g.setAttribute('aB', new T3.InstancedBufferAttribute(a, 4)); m.frustumCulled = false; return m;
  }

  /** Streets, squares, traffic and water in one sheet. */
  const ground = () => new T3.Mesh(new T3.PlaneGeometry(4200, 4200).rotateX(-Math.PI / 2), new T3.ShaderMaterial({
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
    fragmentShader: `varying vec3 vP; uniform vec3 uEye, uA, uB; uniform float uT; ${GLSL}
      // cars on one street: x along it, y across it; white lamps come, red lamps go
      vec3 cars(vec2 p, float id, float px){ vec3 c = vec3(0.); for (int k = 0; k < 4; k++) { float lane = (float(k) - 1.5)*3.6, dir = k < 2 ? 1. : -1., v = 9. + 4.*h1(vec2(id, float(k))), gap = 26. + 22.*h1(vec2(id*3., float(k) + 5.)), x = p.x - dir*uT*v, i = floor(x/gap), jit = h1(vec2(i, id + float(k)*7.)), here = step(jit, .62), f = (fract(x/gap) - .5)*gap + (jit - .3)*9.; float w = max(.55, px*.6), a = exp(-pow((p.y - lane - .7)/w, 2.)) + exp(-pow((p.y - lane + .7)/w, 2.)), head = exp(-pow((f - 2.2*dir)/max(.6, px*.7), 2.)), tail = exp(-pow((f + 2.2*dir)/max(.6, px*.7), 2.)), pool = exp(-pow((p.y - lane)/2.2, 2.))*smoothstep(0., 3., (f - 2.2*dir)*dir)*exp(-max((f - 2.2*dir)*dir, 0.)/7.); float dim = .55/w; c += here*(vec3(2.6, 2.4, 2.0)*head*a*dim + vec3(2.2, .12, .06)*tail*a*dim + vec3(.30, .27, .20)*pool); } return c; }
      void main(){
        float d = length(vP - uEye), px = d*.0011; vec2 b = vP.xz/${BLOCK.toFixed(1)}, id = floor(b + .5), q = (b - id)*${BLOCK.toFixed(1)}; float half_ = ${(BLOCK / 2).toFixed(1)}, rd = ${(ROAD / 2).toFixed(1)};
        vec2 toRoad = half_ - abs(q); vec2 rid = floor(b) + .5; vec2 across = vP.xz - rid*${BLOCK.toFixed(1)}; bool sq = max(abs(vP.x), abs(vP.z)) < ${(BLOCK * 1.5 - ROAD / 2).toFixed(1)};
        float wet = n1(vP.xz*.35)*.6 + n1(vP.xz*1.3)*.4; vec3 c = vec3(.045, .046, .055)*(.7 + .6*wet);                      // pavement and yards
        if (!sq && vP.z < ${(BLOCK * 5.9).toFixed(1)}) {
          bool a = toRoad.x < rd, e = toRoad.y < rd; if (a || e) { c = vec3(.022, .023, .029)*(.7 + .7*wet);
            if (a != e) { vec2 s = a ? vec2(vP.z, across.x) : vec2(vP.x, across.y); float i = a ? rid.x*2. + 100. : rid.y*2. + 301.; float ln = smoothstep(.22 + px, .12, abs(s.y))*step(.5, fract(s.x/7.)); c += .16*ln*smoothstep(400., 60., d); c += cars(s, i, px); }
            else { float z = max(abs(across.x), abs(across.y)); c += .10*step(.5, fract((abs(across.x) > abs(across.y) ? across.y : across.x)/1.6))*step(8.6, z)*step(z, 10.6)*smoothstep(260., 60., d); } }
          vec2 lp = vec2(min(toRoad.x, toRoad.y) - rd - 1.2, (mod((toRoad.x < toRoad.y ? vP.z : vP.x) + 11.5, 23.) - 11.5)); float lamp = exp(-dot(lp, lp)/60.); c += vec3(1., .60, .28)*lamp*.20 + vec3(1.9, 1.25, .65)*exp(-dot(lp, lp)/max(.5, px*px*1.2))*min(1., .8/max(px, .4)); }
        else if (sq) { // the square: paving in rings round the arena, light from the glass and the ribbon
          float r = length(vP.xz*vec2(.80, 1.)), ring = smoothstep(.10 + px, .04, abs(fract(r/6.) - .5)*6. - .0), sp = smoothstep(.12 + px, .05, abs(fract(atan(vP.z, vP.x)*12./3.14159) - .5)*r*.26); c = vec3(.090, .092, .105)*(.75 + .5*wet) - .02*max(ring, sp*.6)*smoothstep(220., 60., d);
          float glow = exp(-max(r - 60., 0.)/16.); c += (vec3(1., .82, .58)*.30 + uB*.34)*glow*(.75 + .5*wet); vec2 lp = mod(vP.xz + 14., 28.) - 14.; c += vec3(1., .85, .62)*exp(-dot(lp, lp)/26.)*.14*step(72., r); }
        if (vP.z >= ${(BLOCK * 5.9).toFixed(1)}) { // the harbour gives back what stands behind it
          vec2 w = vP.xz*vec2(.12, .5) + vec2(0., uT*.25); float rip = n1(w) + .5*n1(w*2.7 + 3.) - .75; c = vec3(.030, .036, .060) + vec3(.13, .085, .075)*(.5 + .5*rip); float str = h1(vec2(floor(vP.x/5.), 2.)), run = exp(-(vP.z - ${(BLOCK * 5.9).toFixed(1)})/(60. + 160.*h1(vec2(floor(vP.x/5.), 9.)))); c += mix(vec3(1., .62, .30), vec3(.6, .8, 1.), step(.75, str))*step(.45, str)*run*max(0., .5 + rip*1.5)*.5; c *= .8 + .4*smoothstep(0., 3., vP.z - ${(BLOCK * 5.9).toFixed(1)}); }
        gl_FragColor = vec4(far(c, d, 0.), 1.);
      }`, uniforms: { uEye: { value: new T3.Vector3() }, uT: { value: 0 }, uA: { value: new T3.Color() }, uB: { value: new T3.Color() } } }));

  const heaven = () => { const m = new T3.Mesh(new T3.SphereGeometry(2050, 32, 20), new T3.ShaderMaterial({ side: T3.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
    fragmentShader: `varying vec3 vP; uniform float uT; ${GLSL}
      void main(){ vec3 d = normalize(vP); float y = max(d.y, 0.), west = pow(max(dot(normalize(d.xz), normalize(vec2(-.45, -.82)))*.5 + .5, 0.), 3.);
        vec3 c = mix(vec3(.030, .045, .105), vec3(.110, .115, .200), exp(-y*5.)); c += vec3(.95, .34, .10)*west*exp(-y*9.)*.75 + vec3(.55, .16, .28)*west*exp(-y*4.)*.22;
        vec2 p = d.xz/(d.y + .16); float cl = n1(p*1.1 + uT*.004)*.55 + n1(p*2.7 - uT*.006)*.28 + n1(p*6.1)*.17; float k = smoothstep(.48, .78, cl)*smoothstep(.0, .10, y); c = mix(c, c*.55 + vec3(.55, .20, .12)*west*exp(-y*4.)*.5 + vec3(.045, .040, .055), k*.85);
        c += step(.9965, h1(floor(d.xz/(d.y + .4)*260.)))*(1. - k)*smoothstep(.18, .5, y)*.35; gl_FragColor = vec4(far(c, 1800.*(1. - smoothstep(0., .16, y)), y*900.), 1.); }`, uniforms: { uT: { value: 0 } } })); m.frustumCulled = false; return m; };

  // ---- the arena ----------------------------------------------------------------------------------------------------
  const RX = 74, RZ = 58, TAU = Math.PI * 2; // half its length and width at the ground
  /** A band round the building: profile [distance out from the wall line, height]. uv: x metres along it, y 0..1 up the profile. */
  function drum(profile, seg = 160) {
    const P = [], U = [], I = [], at = a => { const c = Math.cos(a), s = Math.sin(a), e = 0.74; return [Math.sign(c) * Math.pow(Math.abs(c), e), Math.sign(s) * Math.pow(Math.abs(s), e)]; }; let run = 0, was = null;
    for (let i = 0; i <= seg; i++) { const [x, z] = at(i / seg * TAU), X = x * RX, Z = z * RZ; if (was) run += Math.hypot(X - was[0], Z - was[1]); was = [X, Z]; profile.forEach(([o, y], k) => { P.push(X * (1 + o / RX), y, Z * (1 + o / RZ)); U.push(run, k / (profile.length - 1)); }); }
    const n = profile.length; for (let i = 0; i < seg; i++) for (let k = 0; k + 1 < n; k++) { const a = i * n + k, b = a + n; I.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T3.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); g.userData.run = run; return g;
  }
  const VS = 'varying vec3 vP, vN; varying vec2 vU; void main(){ vP = position; vN = normal; vU = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }';
  function building(add, sign) {
    const U = () => ({ uEye: { value: new T3.Vector3() }, uT: { value: 0 }, uA: { value: new T3.Color() }, uB: { value: new T3.Color() } }), mat = (body, more = {}, o = {}) => new T3.ShaderMaterial(Object.assign({ side: T3.DoubleSide, uniforms: Object.assign(U(), more), vertexShader: VS, fragmentShader: `varying vec3 vP, vN; varying vec2 vU; uniform vec3 uEye, uA, uB; uniform float uT; ${Object.keys(more).map(k => `uniform sampler2D ${k};`).join(' ')} ${GLSL} void main(){ vec3 c; float d = length(vP - uEye); ${body} gl_FragColor = vec4(far(c, d, vP.y), 1.); }` }, o));
    // glass hall: people and stairs behind it, fins in front, brighter by the doors
    add(drum([[0, 0], [1.6, 17]]), mat(`float x = vU.x, y = vP.y; vec2 q = vec2(x/2.4, y/4.2), i = floor(q), f = fract(q), px = fwidth(q); float bar = max(smoothstep(.05 + px.x, .03, min(f.x, 1. - f.x)), smoothstep(.035 + px.y, .02, min(f.y, 1. - f.y)));
      float deep = n1(vec2(x*.16, i.y*3.)), shop = h1(vec2(floor(x/9.), i.y)); vec3 warm = mix(vec3(1.05, .74, .42), vec3(.95, .88, .78), shop); c = warm*(.34 + .55*deep)*(1. - .25*f.y); c = mix(c, uB*1.1, step(.86, shop)*.7);
      vec2 w = vec2(x/1.15 + uT*.15*sin(i.y + 1.), f.y*4.2); float who = h1(vec2(floor(w.x), i.y + 3.)), man = step(who, .55)*smoothstep(.34, .22, abs(fract(w.x) - .5))*step(w.y, 1.55 + .3*who); c *= 1. - .62*man*smoothstep(160., 40., d); c *= 1. - .8*bar; c *= .8 + .35*smoothstep(8., 0., y);`));
    // the bowl leans out over the glass: folded metal with thin lines of light in the club's colour
    add(drum(Array.from({ length: 13 }, (_, i) => { const t = i / 12, c = (1 - t) * (1 - t), m = 3 * t * (1 - t) * (1 - t), n = 3 * t * t * (1 - t), e = t * t * t; return [1.6 * (1 - t) * c + 8.5 * m + 13.2 * n + 5.0 * e, 17 * (1 - t) * c + 21 * m + 33 * n + 37.2 * e]; })), mat(`float x = vU.x, f = fract(x/3.6 + .35*sin(vU.y*3.14)), px = fwidth(x/3.6); vec3 n = normalize(vN); float fold = abs(f - .5)*2., sky = .5 + .5*n.y; c = vec3(.105, .112, .135)*(.45 + .9*sky)*(.72 + .5*fold) + vec3(.35, .17, .10)*max(dot(n, normalize(vec3(-.45, .1, -.82))), 0.)*.5;
      float seam = smoothstep(.035 + px, .015, abs(f - .5)), run = .55 + .45*sin(x*.05 - uT*1.6); c += uB*seam*(.35 + 1.1*run)*smoothstep(.0, .15, vU.y)*smoothstep(1., .85, vU.y); c += vec3(1., .74, .45)*.12*smoothstep(.25, 0., vU.y);`));
    // the ribbon board: the club's name runs round it
    const run = drum([[9.9, 26.0], [10.4, 30.2]]), rib = add(run, mat(`float x = vU.x/${(run.userData.run / 6).toFixed(3)}; vec2 q = vec2(1. - fract(x + uT*.006), vU.y); vec4 t = texture2D(tSign, q); float led = .82 + .18*step(.25, fract(vU.x*4.))*step(.25, fract(vU.y*36.)); c = mix(uA*.35 + .02, t.rgb*1.7, t.a)*mix(1., led, smoothstep(60., 15., d)); c += uB*1.4*max(smoothstep(.05, .02, vU.y), smoothstep(.95, .98, vU.y));`, { tSign: { value: sign } }));
    // the roof: a shallow shell with ribs, the crest lit on top
    const R = []; for (let i = 0; i <= 14; i++) { const t = i / 14; R.push([5 - (RZ + 4.9) * t, 37.2 + 9.5 * Math.sin(t * Math.PI / 2)]); }
    { const P = [], Ux = [], I = [], seg = 120; for (let i = 0; i <= seg; i++) { const c = Math.cos(i / seg * TAU), s = Math.sin(i / seg * TAU), e = 0.74, x = Math.sign(c) * Math.pow(Math.abs(c), e), z = Math.sign(s) * Math.pow(Math.abs(s), e); for (let k = 0; k <= 14; k++) { const t = k / 14, q = 1 - t; P.push(x * (RX + 5) * q, 37.2 + 9.5 * (1 - q * q), z * (RZ + 5) * q); Ux.push(i / seg, t); } } for (let i = 0; i < seg; i++) for (let k = 0; k < 14; k++) { const a = i * 15 + k, b = a + 15; I.push(a, a + 1, b, b, a + 1, b + 1); }
      const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T3.Float32BufferAttribute(Ux, 2)); g.setIndex(I); g.computeVertexNormals();
      this.roof = add(g, mat(`float a = vU.x*48., f = abs(fract(a) - .5)*2., px = fwidth(a)*2.; vec3 n = normalize(vN); c = vec3(.125, .135, .165)*(.55 + .6*n1(vP.xz*.09)) + vec3(.30, .14, .10)*max(dot(n, normalize(vec3(-.6, .35, -.72))), 0.)*.35; c *= 1. - .30*smoothstep(1. - .10 - px, 1., f)*(1. - vU.y); c += uB*.9*smoothstep(.02, .0, vU.y); vec2 q = vP.xz/vec2(44., 44.); if (max(abs(q.x), abs(q.y)) < .5) { vec4 t = texture2D(tCrest, vec2(q.x + .5, .5 - q.y)); c = mix(c, t.rgb*.85, t.a); } vec2 l = abs(vP.xz) - vec2(38., 26.); c += vec3(2.2, .12, .06)*exp(-dot(l, l)*.8)*step(.5, fract(uT*.5));`, { tCrest: { value: null } })); }
    // the way in: a deep canopy with the arena's name
    const box = (w, h, d, x, y, z) => { const g = new T3.BoxGeometry(w, h, d); g.translate(x, y, z); return g; };
    add(box(46, 1.3, 13, 0, 9.2, RZ + 6.5), mat('c = vec3(.09, .095, .115) + uB*1.6*step(vN.z, .5)*0. + vec3(1., .80, .52)*.9*step(vN.y, -.5)*(.6 + .4*step(.5, fract(vP.x/3.))) + uB*1.5*step(.5, vN.z)*smoothstep(.45, .35, abs(vP.y - 8.75));'));
    for (const x of [-20, -7, 7, 20]) add(box(0.7, 8.6, 0.7, x, 4.3, RZ + 11.5), mat('c = vec3(.12, .125, .14) + vec3(1., .78, .50)*.35*smoothstep(3., 8.5, vP.y);'));
    this.name = add(new T3.PlaneGeometry(42, 5.2).translate(0, 12.6, RZ + 13.1), mat('vec4 t = texture2D(tName, vU); if (t.a < .04) discard; c = t.rgb*2.0*t.a + uB*.25*(1. - t.a);', { tName: { value: null } }));
    return rib;
  }

  /** A small figure in a winter coat: legs, coat, arms, head with a hat. */
  function person() {
    const parts = [], lay = (g, x, y, z) => { g.translate(x, y, z); parts.push(g.toNonIndexed()); }; for (const s of [-1, 1]) { lay(new T3.CylinderGeometry(0.075, 0.065, 0.80, 6), s * 0.09, 0.42, 0); const a = new T3.CylinderGeometry(0.055, 0.05, 0.62, 6); a.rotateZ(s * 0.12); lay(a, s * 0.27, 1.10, 0.02); }
    { const c = new T3.CylinderGeometry(0.19, 0.24, 0.72, 10); c.scale(1, 1, 0.68); lay(c, 0, 1.10, 0); const h = new T3.SphereGeometry(0.17, 10, 5); h.scale(1.15, 0.5, 0.75); lay(h, 0, 1.45, 0); } lay(new T3.SphereGeometry(0.115, 10, 8), 0, 1.63, 0);
    const n = parts.reduce((s, g) => s + g.attributes.position.count, 0), P = new Float32Array(n * 3), N = new Float32Array(n * 3); let k = 0; for (const g of parts) { P.set(g.attributes.position.array, k); N.set(g.attributes.normal.array, k); k += g.attributes.position.array.length; } const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(P, 3)); g.setAttribute('normal', new T3.BufferAttribute(N, 3)); return g;
  }
  /** People on their way to the doors, lamp posts and bare trees with lights in them. */
  function street(r, add) {
    const L1 = [], T1 = []; for (let i = 0; i < 520; i++) { const a = r() < 0.7 ? Math.PI / 2 + r.norm() * 0.55 : r() * TAU, d = 66 + Math.pow(r(), 1.4) * 58; L1.push([Math.cos(a) * d * 1.2, Math.sin(a) * d, r() * TAU, r()]); }
    const body = person(); const men = new T3.InstancedMesh(body, new T3.ShaderMaterial({ uniforms: { uEye: { value: new T3.Vector3() }, uT: { value: 0 }, uA: { value: new T3.Color() }, uB: { value: new T3.Color() } },
      vertexShader: `attribute vec4 aM; varying vec3 vN, vP; varying float vS; uniform float uT; void main(){ vS = aM.w; vec2 to = normalize(vec2(0., 70.) - aM.xy); float go = mod(uT*1.25 + aM.w*60., 34.); vec2 p = aM.xy + to*go*step(75., length(aM.xy)); float face_ = length(aM.xy) > 75. ? atan(to.x, to.y) : aM.z, c = cos(face_), s = sin(face_), stride = length(aM.xy) > 75. ? sin(uT*5.5 + aM.w*40.) : 0.; vec3 l = position; l.z += (l.y < .8 ? sign(l.x)*(.8 - l.y)*.45*stride : 0.); vP = vec3(0., l.y, 0.); l *= .92 + .16*aM.w; vec3 w = vec3(c*l.x + s*l.z, l.y, -s*l.x + c*l.z) + vec3(p.x, .03*abs(stride), p.y); vP.xz = w.xz; vN = vec3(c*normal.x + s*normal.z, normal.y, -s*normal.x + c*normal.z); gl_Position = projectionMatrix*modelViewMatrix*vec4(w, 1.); }`,
      fragmentShader: `varying vec3 vN, vP; varying float vS; uniform vec3 uEye, uA, uB; ${GLSL} void main(){ float y = vP.y; vec3 coat = vS < .45 ? mix(uA, uB, step(.3, fract(vS*17.)))*.6 : vec3(.10, .10, .12)*(.5 + fract(vS*31.)); vec3 c = y > 1.53 ? mix(vec3(.42, .28, .20), mix(uB, vec3(.10), step(.5, fract(vS*77.))), step(.35, fract(vS*53.))*step(1.64, y)) : y < .76 ? vec3(.05, .055, .075) : coat; vec3 in_ = normalize(vec3(-vP.x*.6, 9., -vP.z)); c *= .25 + 1.2*max(dot(normalize(vN), in_), 0.)*vec3(1., .8, .55); gl_FragColor = vec4(far(c, length(vP - uEye), 0.), 1.); }` }), L1.length);
    body.setAttribute('aM', new T3.InstancedBufferAttribute(new Float32Array(L1.flat()), 4)); men.frustumCulled = false; add(null, null, men);
    const P = [], C = [], put = (a, b, w, col) => { const s = [w, 0, 0], q = P.length / 3; for (const [p, k] of [[a, -1], [a, 1], [b, 1], [b, -1]]) { P.push(p[0] + s[0] * k, p[1], p[2]); C.push(...col); } return q; }, I = [], quad = (a, b, w, col) => { const q = put(a, b, w, col); I.push(q, q + 1, q + 2, q, q + 2, q + 3); };
    for (let i = 0; i < 64; i++) { const a = i / 64 * TAU, d = 88 + (i % 2) * 14, x = Math.cos(a) * d * 1.18, z = Math.sin(a) * d; if (Math.abs(x) < 26 && z > 0) continue; // a clear way to the doors
      if (i % 4 === 0) { quad([x, 0, z], [x, 7.5, z], 0.10, [0.05, 0.05, 0.06]); quad([x, 7.4, z], [x, 7.9, z], 0.55, [2.6, 1.9, 1.1]); } else { quad([x, 0, z], [x, 3.4, z], 0.16, [0.05, 0.04, 0.04]); for (let k = 0; k < 26; k++) { const b = r() * TAU, e = r.range(0.5, 2.3), y = 3 + r() * 3.4, t = [x + Math.cos(b) * e, y + e * 0.5, z + Math.sin(b) * e]; quad([x, 2.6 + r() * 2, z], t, 0.035, [0.06, 0.05, 0.05]); if (k % 2) quad(t, [t[0], t[1] + 0.14, t[2]], 0.07, [1.9, 1.3, 0.62]); } } }
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T3.Float32BufferAttribute(C, 3)); g.setIndex(I); add(g, new T3.ShaderMaterial({ side: T3.DoubleSide, vertexColors: true, uniforms: { uEye: { value: new T3.Vector3() } }, vertexShader: 'varying vec3 vC, vP; void main(){ vC = color; vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }', fragmentShader: `varying vec3 vC, vP; uniform vec3 uEye; ${GLSL} void main(){ gl_FragColor = vec4(far(vC, length(vP - uEye), vP.y), 1.); }` }));
  }
  /** Four beams that wander over the clouds. */
  function beams(add) { const l = []; for (const [x, z, k] of [[-58, -40, 0], [58, -40, 1], [-58, 40, 2], [58, 40, 3]]) { const g = new T3.CylinderGeometry(15, 0.9, 260, 20, 1, true); g.translate(0, 130, 0); const m = add(g, new T3.ShaderMaterial({ transparent: true, depthWrite: false, blending: T3.AdditiveBlending, side: T3.DoubleSide, uniforms: { uB: { value: new T3.Color() } }, vertexShader: 'varying vec3 vN, vV; varying float vY; void main(){ vec4 q = modelViewMatrix*vec4(position, 1.); vN = normalMatrix*normal; vV = -q.xyz; vY = position.y/260.; gl_Position = projectionMatrix*q; }', fragmentShader: 'varying vec3 vN, vV; varying float vY; uniform vec3 uB; void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.2); gl_FragColor = vec4((uB*.6 + .25)*f*pow(1. - vY, 1.7)*.16, 1.); }' })); m.matrixAutoUpdate = true; m.position.set(x, 38, z); m.userData.k = k; l.push(m); } return l; }
  function snowfall(r, n) { const P = new Float32Array(n * 3); for (let i = 0; i < P.length; i++) P[i] = r(); const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(P, 3)); const m = new T3.Points(g, new T3.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uEye: { value: new T3.Vector3() }, uT: { value: 0 }, uPx: { value: 700 } }, vertexShader: 'uniform vec3 uEye; uniform float uT, uPx; varying float vA; void main(){ vec3 s = vec3(90., 60., 90.), q = position*s + vec3(sin(uT*.6 + position.y*40.)*1.6 + uT*2.2, -uT*3.4, sin(uT*.5 + position.x*50.)*1.6); q = mod(q - uEye, s) - s*.5; vec4 v = viewMatrix*vec4(q + uEye + vec3(0., float(' + Y.toFixed(1) + '), 0.), 1.); gl_Position = projectionMatrix*v; float d = -v.z; vA = smoothstep(1.5, 6., d)*smoothstep(45., 20., d); gl_PointSize = clamp(uPx*.055/max(d, .5), 1., 7.); }', fragmentShader: 'varying float vA; void main(){ float r = length(gl_PointCoord - .5); if (r > .5) discard; gl_FragColor = vec4(vec3(.85, .88, .95)*.55, vA*.6*smoothstep(.5, .15, r)); }' })); m.frustumCulled = false; return m; }

  F.City = class {
    constructor(scene, seed, rich = 1) {
      const r = F.stream(seed), g = (this.group = new T3.Group()); this.mats = []; this.t = 0; g.position.y = Y; const add = (geo, mat, mesh) => { const m = mesh || new T3.Mesh(geo, mat); m.material.fragmentShader = m.material.fragmentShader.replace(/\}\s*$/, '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'); m.frustumCulled = false; g.add(m); this.mats.push(m.material); return m; }; this.gone = [];
      add(null, null, heaven()); add(null, null, ground()); add(null, null, towers(r)); this.rib = building.call(this, add, null); street(r, add); this.beams = beams(add); this.snow = add(null, null, snowfall(r, rich ? 2600 : 900)); g.visible = false; scene.add(g); this.scene = scene;
    }
    /** Hang up the home club's colours, crest and the name of its rink. */
    dress(T, name) {
      for (const t of this.gone) t.dispose(); const k = T.home, lum = c => L.lum(c), [a, b] = lum(k.trim) > lum(k.base) ? [k.base, k.trim] : [k.trim, k.base], A = new T3.Color(a), B = new T3.Color(b); if (lum(b) < 0.12) B.set(k.line); for (const m of this.mats) { if (m.uniforms.uA) m.uniforms.uA.value.copy(A); if (m.uniforms.uB) m.uniforms.uB.value.copy(B); }
      const tex = c => { const t = new T3.CanvasTexture(c); t.colorSpace = T3.SRGBColorSpace; t.anisotropy = 8; this.gone.push(t); return t; };
      { const c = L.canvas(2048, 128), g = c.getContext('2d'); g.clearRect(0, 0, 2048, 128); L.crest(g, T.crest, k, 90, 64, 56); g.fillStyle = '#f4f7fa'; g.font = `700 84px ${L.FONT}`; g.textBaseline = 'middle'; g.fillText(`${T.city} ${T.name}`.toUpperCase(), 190, 68); L.crest(g, T.crest, k, 1180, 64, 56); g.fillText('GAME NIGHT', 1280, 68); this.rib.material.uniforms.tSign.value = tex(c); this.rib.material.uniforms.tSign.value.wrapS = T3.RepeatWrapping; }
      { const c = L.canvas(512, 512), g = c.getContext('2d'); L.crest(g, T.crest, k, 256, 256, 235); this.roof.material.uniforms.tCrest.value = tex(c); }
      { const c = L.canvas(2048, 256), g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.font = `700 200px ${L.FONT}`; g.textBaseline = 'middle'; g.textAlign = 'center'; const w = g.measureText(name).width, q = Math.min(1, 1940 / w); g.translate(1024, 136); g.scale(q, 1); g.fillText(name, 0, 0); this.name.material.uniforms.tName.value = tex(c); }
    }
    /** eye: where the camera is in the city's own space. */
    update(dt, eye, px) { this.t += dt; for (const m of this.mats) { const u = m.uniforms; if (u.uEye) u.uEye.value.copy(eye); if (u.uT) u.uT.value = this.t; if (u.uPx) u.uPx.value = px; } for (const b of this.beams) { const k = b.userData.k; b.rotation.set(0.42 * Math.sin(this.t * 0.31 + k * 1.9) - (k > 1 ? -0.12 : 0.12), 0, 0.42 * Math.cos(this.t * 0.27 + k * 2.3)); } }
    dispose() { this.scene.remove(this.group); this.group.traverse(o => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } }); for (const t of this.gone) t.dispose(); }
  };
})(globalThis.FSH);
