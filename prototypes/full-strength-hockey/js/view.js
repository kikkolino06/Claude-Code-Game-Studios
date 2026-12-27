// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// The picture: renderer, quality levels, the order of the passes (shadows and mirror picture,
// skate marks, the scene, then occlusion, reflections kept, air, focus, lens, bloom and the grade) and what is drawn each frame.
(function (F) {
  const T3 = globalThis.THREE, FX = globalThis.FX, { M, tune } = F, L = F.Look, K = F.RINK;

  /** What each level draws. px: pixels per screen pixel, at most; crowd: share of the upper seats filled;
      ssr: steps a reflected ray takes; air: steps through the mist, and how small its picture is. */
  F.QUALITY = {
    cheap: { px: 0.5, msaa: 0, mirror: 0, shadow: 0, tex: 512, ao: 0, bloom: 0, crowd: 0.2, marks: 1024, detail: 0.5, aniso: 1, dof: 0, post: 0 },
    low: { px: 0.8, msaa: 0, mirror: 0, shadow: 1024, tex: 512, ao: 0, bloom: 0, crowd: 0.35, marks: 2048, detail: 0.7, aniso: 2, dof: 0, post: 0 },
    medium: { px: 1, msaa: 0, mirror: 0.33, shadow: 2048, tex: 1024, ao: 0, bloom: 1, crowd: 0.7, marks: 2048, detail: 0.85, aniso: 4, dof: 0, post: 1, ssr: 0, air: [9, 4] },
    high: { px: 1.25, msaa: 4, mirror: 0.5, shadow: 4096, tex: 1024, ao: 1, bloom: 1, crowd: 1, marks: 4096, detail: 1, aniso: 8, dof: 1, post: 1, ssr: 14, air: [14, 3] },
    ultra: { px: 2, msaa: 4, mirror: 0.75, shadow: 4096, tex: 2048, ao: 2, bloom: 1, crowd: 1, marks: 4096, detail: 1.4, aniso: 16, dof: 1, post: 1, ssr: 24, air: [22, 2] },
  };

  // The grade: AgX for soft highlights, then contrast and colour back in, the way a broadcast looks.
  const GRADE = `
    vec3 fshCurve(vec3 x){ vec3 a = x*x, b = a*a; return 15.5*b*a - 40.14*b*x + 31.96*b - 6.868*a*x + .4298*a + .1191*x - .00232; }
    vec3 fshGrade(vec3 c){
      const mat3 S2R = mat3(vec3(.6274,.0691,.0164), vec3(.3293,.9195,.0880), vec3(.0433,.0113,.8956)), R2S = mat3(vec3(1.6605,-.1246,-.0182), vec3(-.5876,1.1329,-.1006), vec3(-.0728,-.0083,1.1187));
      const mat3 IN = mat3(vec3(.856627153315983,.137318972929847,.11189821299995), vec3(.0951212405381588,.761241990602591,.0767994186031903), vec3(.0482516061458583,.101439036467562,.811302368396859));
      const mat3 OUT = mat3(vec3(1.1271005818144368,-.1413297634984383,-.14132976349843826), vec3(-.11060664309660323,1.157823702216272,-.11060664309660294), vec3(-.016493938717834573,-.016493938717834257,1.2519364065950405));
      c = IN*(S2R*max(c, 0.)); c = clamp((log2(max(c, 1e-10))+12.47393)/16.5, 0., 1.); c = fshCurve(c);
      c = pow(max(c, 0.), vec3(1.42)); c = 1. - pow(1. - min(c, 1.), vec3(1.34)); float l = dot(c, vec3(.2126,.7152,.0722)); c = l + (c-l)*1.30;
      c = OUT*c; c = pow(max(c, 0.), vec3(2.2)); return clamp(R2S*c, 0., 1.);
    }`;
  T3.ShaderChunk.tonemapping_pars_fragment = T3.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', GRADE + '\nvec3 CustomToneMapping( vec3 color ) { return fshGrade(color*toneMappingExposure); }');

  let Finish = null;
  if (FX) Finish = class extends FX.Effect {
    constructor() {
      super('Finish', GRADE + F.LENS_GLSL + `
        uniform float uExp, uVig, uFade, uSeed, uLens, uBars, uAir; uniform vec3 uTint; uniform sampler2D tAir, tStreak; uniform vec2 uAirN;
        void mainUv(inout vec2 uv){ uv = bent(uv, uLens); }
        // the air was walked through on a small picture: take the neighbours that lie as deep as this point
        vec4 airAt(vec2 uv, float z){ vec2 p = uv*uAirN - .5, f = fract(p); p = floor(p); vec4 s = vec4(0.); float q = 0.;
          for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) { vec2 a = (p + vec2(float(x), float(y)) + .5)/uAirN; float w = (x == 0 ? 1.-f.x : f.x)*(y == 0 ? 1.-f.y : f.y); w = w*exp(-min(30., abs(getViewZ(readDepth(a)) - z)/(.4 - .05*z)*3.)) + 1e-5; s += texture2D(tAir, a)*w; q += w; }
          return s/q; }
        float hh(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
        void mainImage(const in vec4 i, const in vec2 uv, const in float depth, out vec4 o){
          vec3 c = i.rgb; vec2 q = vUv-.5;
          if (uLens > 0.) { float s = uLens*q.x*(.25 + abs(q.x)*2.)*.0022; vec4 a = texture2D(inputBuffer, uv + vec2(s, 0.)), b = texture2D(inputBuffer, uv - vec2(s, 0.)), n = texture2D(inputBuffer, uv); c.r += a.r - n.r; c.b += b.b - n.b; } // red and blue part, sideways
          if (uAir > 0.) { vec4 a = airAt(uv, getViewZ(depth)); c = c*mix(1., a.a, uAir) + a.rgb*uAir; }
          if (uLens > 0.) c += texture2D(tStreak, uv).rgb*vec3(.16, .42, 1.)*uLens*uLens*.42;
          float r2 = mix(dot(q, q), q.x*q.x*1.25 + q.y*q.y*.55, uLens), v = 1.-uVig*smoothstep(.18, .95, r2*2.2); c = fshGrade(max(c, 0.)*uExp*v*uTint);
          c += (hh(gl_FragCoord.xy + uSeed) - .5)*.030*pow(c + 1e-5, vec3(.62))*(1.-.6*c); c *= 1.-smoothstep(-.0008, .0008, abs(q.y) - uBars); o = vec4(max(c*(1.-uFade), 0.), 1.);
        }`, { blendFunction: FX.BlendFunction.SRC, attributes: FX.EffectAttribute.DEPTH, uniforms: new Map([['uLens', new T3.Uniform(0)], ['uBars', new T3.Uniform(1)], ['uAir', new T3.Uniform(0)], ['tAir', new T3.Uniform(null)], ['tStreak', new T3.Uniform(null)], ['uAirN', new T3.Uniform(new T3.Vector2(1, 1))], ['uExp', new T3.Uniform(1)], ['uVig', new T3.Uniform(0.5)], ['uFade', new T3.Uniform(0)], ['uSeed', new T3.Uniform(0)], ['uTint', new T3.Uniform(new T3.Vector3(1, 1, 1))]]) });
    }
  };

  F.View = class {
    constructor(canvas, level, cheap) {
      const q = (this.q = F.QUALITY[cheap ? 'cheap' : level]); this.level = level; this.cheap = cheap;
      const r = (this.r = new T3.WebGLRenderer({ canvas, antialias: !cheap && !q.post, powerPreference: 'high-performance', stencil: false }));
      r.shadowMap.enabled = q.shadow > 0; r.shadowMap.type = T3.PCFShadowMap; r.shadowMap.autoUpdate = false; r.toneMapping = T3.CustomToneMapping; r.info.autoReset = false; L.maxAniso = Math.min(q.aniso, r.capabilities.getMaxAnisotropy());
      this.scale = 1; this.scene = new T3.Scene(); this.scene.background = new T3.Color('#040507'); this.scene.fog = new T3.FogExp2('#0a0d13', 0.0052);
      this.scene.environment = L.env = L.environment(r); this.scene.environmentIntensity = 0.62;
      this.camera = new T3.PerspectiveCamera(30, 1, 0.12, 160); this.camera.layers.enable(F.LAYER.MAIN);
      this.shade = new T3.PerspectiveCamera(1, 1, 0.1, 0.2); this.shade.position.y = -400; this.shade.layers.set(0); this.shade.layers.enable(F.LAYER.LIGHT); this.shade.updateMatrixWorld(); this.tiny = new T3.WebGLRenderTarget(4, 4);
      this.lens = 0; this.wide = false; this.reflect = q.ssr && FX ? new F.Reflect(q.ssr) : null; this.ice = new F.Ice(r, this.scene, q, this.reflect); this.arena = new F.Arena(r, this.scene, q); this.people = new F.People(this.scene, q); this.people.r = r; this.spray = new F.Spray(this.scene, q);
      if (this.reflect) for (const s of this.arena.shiny) this.reflect.shine(...s);
      this.puck = this.makePuck(); this.exposure = tune.exposure;
      // a material that wants more or less of the building than the rest carries the building's picture itself
      this.scene.traverse(o => { for (const m of o.material ? [].concat(o.material) : []) if (m.isMeshStandardMaterial && m.envMapIntensity !== 1) { m.envMap = L.env; m.envMapIntensity *= this.scene.environmentIntensity; } }); this.fade = 0; this.focus = 0; this.blurOn = false; this.size(canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight);
    }
    makePuck() {
      const g = new T3.CylinderGeometry(K.PUCK_R, K.PUCK_R, K.PUCK_H * 2, 28, 1), rim = new T3.MeshStandardMaterial({ color: '#0b0b0c', roughness: 0.62 }), c = L.canvas(128, 128), x = c.getContext('2d'); x.fillStyle = '#0c0c0d'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#d9d9d4'; x.lineWidth = 5; x.beginPath(); x.arc(64, 64, 46, 0, 7); x.stroke(); x.fillStyle = '#d9d9d4'; x.font = `italic 800 40px ${L.FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('FSH', 64, 68);
      const top = new T3.MeshStandardMaterial({ map: L.tex(c, { color: true }), roughness: 0.55 }), m = new T3.Mesh(g, [rim, top, top]); m.castShadow = true; m.matrixAutoUpdate = false; m.frustumCulled = false; this.scene.add(m);
      // a dark halo on the ice under it, so the eye finds it from the stands
      const h = new T3.Mesh(new T3.CircleGeometry(1, 28).rotateX(-Math.PI / 2), new T3.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 0 }, col: { value: new T3.Color('#0a1622') } }, vertexShader: 'varying vec2 u; void main(){ u = position.xz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 u; uniform float k; uniform vec3 col; void main(){ float r = length(u); gl_FragColor = vec4(col, k*(1.-smoothstep(.15,1.,r))); }' })); h.layers.set(F.LAYER.MAIN); h.renderOrder = 2; h.position.y = 0.004; this.scene.add(h); this.halo = h;
      return m;
    }
    size(w, h) {
      this.w = w; this.h = h; const r = this.r, px = Math.min(this.q.px, Math.max(1, globalThis.devicePixelRatio || 1) * (this.q.px < 1 ? this.q.px : 1)) * this.scale;
      r.setPixelRatio(px); r.setSize(w, h, false); const got = r.getDrawingBufferSize(new T3.Vector2()), W = got.x, H = got.y; this.W = W; this.H = H; this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.ice.mirror.size(W, H); this.compose(W, H);
    }
    /** Dynamic resolution: 1 is the level's own size. */
    rescale(k) { k = M.clamp(Math.round(k * 20) / 20, 0.5, 1); if (k !== this.scale) { this.scale = k; this.size(this.w, this.h); } }
    compose(W, H) {
      const q = this.q; if (!q.post || !FX) return;
      if (this.fx) { this.fx.setSize(this.w, this.h, false); return; } // it takes the size of the page, and multiplies by the pixel ratio itself
      const c = (this.fx = new FX.EffectComposer(this.r, { frameBufferType: T3.HalfFloatType, multisampling: q.msaa, depthBuffer: true, stencilBuffer: false }));
      c.addPass(new FX.RenderPass(this.scene, this.camera));
      if (q.ao) { const a = (this.ao = new FX.N8AOPostPass(this.scene, this.camera, W, H)), g = a.configuration; g.aoRadius = 0.55; g.distanceFalloff = 0.6; g.intensity = 2.6; g.color = new T3.Color('#0a1018'); g.halfRes = q.ao < 2; g.gammaCorrection = false; a.setQualityMode(q.ao < 2 ? 'Performance' : 'Medium'); c.addPass(a); }
      if (this.reflect) c.addPass(this.reflect.pass(this.camera)); if (q.air) { c.addPass((this.air = new F.Air(this.camera, ...q.air))); this.scene.fog.density = 0.0022; }
      if (q.dof) { this.dof = new FX.DepthOfFieldEffect(this.camera, { focusDistance: 5, focusRange: 6, bokehScale: 3.4, resolutionScale: 0.5 }); this.dofPass = new FX.EffectPass(this.camera, this.dof); this.dofPass.enabled = false; c.addPass(this.dofPass); }
      c.addPass((this.streaks = new F.Streaks()));
      this.finish = new Finish(); const list = []; if (q.bloom) list.push((this.bloom = new FX.BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.55, luminanceSmoothing: 0.6, intensity: 0.42, radius: 0.66, blendFunction: FX.BlendFunction.ADD }))), this.bloom.setAttributes(FX.EffectAttribute.DEPTH); // the library sorts by attribute: glow belongs before the grade, not after
      c.addPass(new FX.EffectPass(this.camera, ...list, this.finish)); if (!q.msaa) c.addPass(new FX.EffectPass(this.camera, new FX.SMAAEffect({ preset: FX.SMAAPreset.MEDIUM })));
      c.setSize(this.w, this.h, false);
    }
    /** Dress the building and the people for a match. */
    stage(match) { this.match = match; this.people.cast(match); this.arena.dress(match); this.ice.paint(F.TEAMS[match.club[0]], match.arena || 'ARENA'); this.ice.marks.fresh(this.cheap ? 0.2 : 1); this.arena.nets.forEach(n => n.reset()); this.spray.clear(); this.r.toneMappingExposure = this.exposure; }
    /** One picture between frames a and b of the film. o: {hide key, bench: true to seat the resting players, focus: metres or 0} */
    draw(a, b, t, dt, o = {}) {
      const { r, scene, camera, people, arena, ice } = this; this.last = b; this.exposure = tune.exposure * (this.dim === undefined ? 1 : this.dim); { const far = o.city ? 4400 : 160; if (camera.far !== far) { camera.far = far; camera.near = o.city ? 1.5 : 0.12; camera.updateProjectionMatrix(); } if (this.ao) this.ao.enabled = !o.city; }
      camera.updateMatrixWorld(); r.info.reset();
      // the puck
      const p = [0, 1, 2, 3, 4, 5, 6, 7].map(i => (a.cut === b.cut ? a.puck[i] + (i === 3 ? M.wrap(b.puck[3] - a.puck[3]) : b.puck[i] - a.puck[i]) * t : b.puck[i])); this.pk = p;
      if (o.puck) { p[0] = o.puck[0]; p[1] = o.puck[1]; p[2] = o.puck[2]; } this.puck.visible = !!o.puck || b.puck[5] < 0.5 && !o.men; const e = new T3.Euler(p[4] * Math.cos(p[3] * 3), p[3], p[4] * Math.sin(p[3] * 3)); this.puck.matrix.makeRotationFromEuler(e); this.puck.matrix.setPosition(p[0], p[1] + K.PUCK_H, p[2]);
      const far = M.sat((camera.position.distanceTo(new T3.Vector3(p[0], 0, p[2])) - 9) / 14) * M.sat((60 - camera.fov) / 20 + 0.3); this.halo.visible = this.puck.visible && far > 0.02 && o.halo !== false; this.halo.position.x = p[0]; this.halo.position.z = p[2]; this.halo.scale.setScalar(0.16 + 0.10 * far + p[1] * 0.12); this.halo.material.uniforms.k.value = 0.55 * far / (1 + p[1] * 1.5);
      // everybody on the ice, then those who rest on the bench
      people.begin(camera, this.H, dt); const seen = new Set(), men = (this.shown = []);
      if (o.men) for (const q of o.men) { men.push(q); people.draw(q, false); } else
      for (let i = 0; i < b.n; i++) { const q = F.between(a, b, i, t); q.speed = b.who[i] ? Math.hypot(b.who[i].vx || 0, b.who[i].vz || 0) : 0; q.kindBack = b.who[i] && b.who[i].back > 0.5; seen.add(q.key); men.push(q); if (o.face) o.face(q); people.draw(q, o.hide === q.key); }
      if (o.extra) for (const q of o.extra) { if (seen.has(q.key)) continue; men.push(q); people.draw(q, false); }
      if (o.bench !== false && !o.men && this.match) this.seat(seen, p);
      people.end(); arena.eye = camera.position; arena.update(this.match, p, b.nets, dt); ice.u.uTime.value = arena.t; const g = arena.lamp, w = g[0] > 0 ? 0 : 1; ice.u.uGoal.value.set((w ? -1 : 1) * (K.L - 1), 0, Math.max(g[0], g[1]) > 0 ? 0.35 * (0.55 + 0.45 * Math.sin(arena.t * 22)) : 0, 0);
      ice.marks.flush();
      // shadows and the mirror picture see the light models of the people
      if (this.q.shadow && !o.city) r.shadowMap.needsUpdate = true;
      const tone = r.toneMapping; r.toneMapping = T3.NoToneMapping;
      if (this.reflect) this.reflect.on(false); if (o.city) { /* the city needs neither */ } else if (ice.on) { ice.mirror.aim(camera); r.setRenderTarget(ice.mirror.rt); r.clear(); r.render(scene, ice.mirror.cam); } else if (this.q.shadow) { r.setRenderTarget(this.tiny); r.render(scene, this.shade); } r.setRenderTarget(null);
      if (this.fx) {
        const f = this.finish.uniforms; f.get('uExp').value = this.exposure; f.get('uFade').value = this.fade; f.get('uSeed').value = (arena.t * 60) % 997; const on = this.dof && o.focus > 0; if (this.dofPass) this.dofPass.enabled = !!on;
        if (on) { const m = this.dof.cocMaterial; m.focusDistance = o.focus; m.focusRange = Math.max(1.7, o.focus * 0.72); if (this.dof.bokehScale !== undefined) this.dof.bokehScale = o.blur || (o.focus < 9 ? 6.5 : 3.4); F.oval(this.dof, this.lens); }
        this.streaks.on = this.lens > 0.01; f.get('uLens').value = this.lens; f.get('tStreak').value = this.streaks.texture; f.get('uBars').value = this.wide ? Math.min(0.501, this.w / this.h / 2.39 / 2) : 0.501;
        if (this.air) { const x = this.air.rt, g2 = this.air.walk.uniforms; f.get('uAir').value = tune.haze; f.get('tAir').value = x.texture; f.get('uAirN').value.set(x.width, x.height); g2.uTime.value = arena.t; g2.uMist.value = 1; g2.uGoal.value.copy(ice.u.uGoal.value); g2.uShow.value.copy(arena.cu.uShow.value); this.air.enabled = tune.haze > 0 && !o.city; if (o.city) f.get('uAir').value = 0; }
        if (this.reflect) this.reflect.on(tune.reflections > 0 && !o.city);
        this.fx.render(dt);
      } else { r.toneMapping = tone; r.toneMappingExposure = this.exposure * (1 - this.fade); r.render(scene, camera); }
      r.toneMapping = tone; this.calls = r.info.render.calls; this.tris = r.info.render.triangles;
    }
    /** The resting players sit on their bench and follow the puck with their heads; penalized ones sit across the ice. */
    seat(seen, puck) {
      const m = this.match; if (!m.bench) return; let k = 0;
      for (const s of m.bench()) {
        if (seen.has(s.key)) continue; const sp = F.benchSpec(k++, this.arena.t), root = { p: [s.x, s.y, s.z], f: F.R.ry(s.h) }, yaw = M.clamp(M.wrap(Math.atan2(puck[0] - s.x, puck[2] - s.z) - s.h), -1.25, 1.25);
        const was = s.who.seatYaw === undefined ? yaw : s.who.seatYaw; s.who.seatYaw = M.lerp(was, yaw, 0.08);
        const b = F.solve(sp, root, { yaw: s.who.seatYaw, pitch: 0.12 }, s.goalie); this.people.draw({ key: s.key, x: s.x, z: s.z, h: s.h, size: s.size, root, bones: b, eye: [M.clamp(yaw - s.who.seatYaw, -0.5, 0.5), 0.1], face: [0, 0, 0.1, 0, 0, 0.2, 0], speed: 0 });
      }
    }
    /** Where a point of the rink is on the page, or null when behind the camera. */
    toScreen(x, y, z) { const v = new T3.Vector3(x, y, z).project(this.camera), q = F.unbend ? F.unbend(v.x / 2, v.y / 2, this.lens) : [v.x / 2, v.y / 2]; return v.z > 1 ? null : [(q[0] + 0.5) * this.w, (0.5 - q[1]) * this.h]; }
    /** The ray under a point of the page. */
    ray(px, py) { const q = [px / this.w - 0.5, 0.5 - py / this.h], n = F.bend ? F.bend(q[0], q[1], this.lens) : q, v = new T3.Vector3(n[0] * 2, n[1] * 2, 0.5).unproject(this.camera), o = this.camera.position; v.sub(o).normalize(); return { o: [o.x, o.y, o.z], d: [v.x, v.y, v.z] }; }
    dispose() { this.r.dispose(); }
  };
})(globalThis.FSH);
