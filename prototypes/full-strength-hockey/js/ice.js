// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// The ice: lines drawn as exact shapes under two centimetres of ice, the mirror picture of
// everything above it, and the cuts and snow that skates leave and that stay for the period.
(function (F) {
  const T3 = globalThis.THREE, { M, tune } = F, K = F.RINK, L = F.Look;
  const EX = 31, EZ = 13.4; // half size of the marks picture, metres

  /** Every blade writes here: red is cuts, green is snow. */
  class Marks {
    constructor(renderer, size) {
      this.r = renderer; const h = Math.round(size * EZ / EX / 4) * 4;
      this.rt = new T3.WebGLRenderTarget(size, h, { format: T3.RGFormat, type: T3.UnsignedByteType, depthBuffer: false, generateMipmaps: true, minFilter: T3.LinearMipmapLinearFilter, magFilter: T3.LinearFilter, anisotropy: L.maxAniso });
      this.cam = new T3.OrthographicCamera(-EX, EX, EZ, -EZ, -1, 1); this.px = 2 * EX / size; this.scene = new T3.Scene(); this.n = 0; this.cap = 700; this.dirty = false; this.age = 0;
      const g = (this.geo = new T3.BufferGeometry()); this.p = new Float32Array(this.cap * 12); this.c = new Float32Array(this.cap * 16); const ix = new Uint16Array(this.cap * 6);
      for (let i = 0; i < this.cap; i++) ix.set([0, 1, 2, 2, 1, 3].map(k => k + i * 4), i * 6);
      g.setAttribute('position', new T3.BufferAttribute(this.p, 3).setUsage(T3.DynamicDrawUsage)); g.setAttribute('ink', new T3.BufferAttribute(this.c, 4).setUsage(T3.DynamicDrawUsage)); g.setIndex(new T3.BufferAttribute(ix, 1));
      const mat = (this.mat = new T3.ShaderMaterial({ transparent: true, side: T3.DoubleSide, depthTest: false, depthWrite: false, blending: T3.CustomBlending, blendSrc: T3.OneFactor, blendDst: T3.OneFactor,
        vertexShader: 'attribute vec4 ink; varying vec4 v; void main(){ v = ink; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'varying vec4 v; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5); } void main(){ float e = 1.-abs(v.z); e = v.w > .5 ? smoothstep(0.,.7,e)*(.35+.65*h(floor(gl_FragCoord.xy))) : smoothstep(0.,.6,e); gl_FragColor = vec4(v.x*e, v.y*e, 0., 1.); }' }));
      this.mesh = new T3.Mesh(g, mat); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
      this.fade = new T3.Mesh(new T3.PlaneGeometry(EX * 2, EZ * 2), new T3.MeshBasicMaterial({ color: new T3.Color(1 / 255, 1 / 255, 0), transparent: true, depthTest: false, blending: T3.CustomBlending, blendEquation: T3.ReverseSubtractEquation, blendSrc: T3.OneFactor, blendDst: T3.OneFactor })); this.fade.visible = false; this.scene.add(this.fade);
      this.last = new Map();
    }
    /** A line on the ice from a to b, w wide, cut and snow 0..1. */
    line(ax, az, bx, bz, w, cut, snow, rough) {
      if (this.n >= this.cap) this.flush();
      const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, hw = Math.max(w, this.px * 1.7) / 2, k = Math.min(1, w / (hw * 2) * 1.8), nx = -dz / l * hw, nz = dx / l * hw, i = this.n++;
      this.p.set([ax + nx, -(az + nz), 0, ax - nx, -(az - nz), 0, bx + nx, -(bz + nz), 0, bx - nx, -(bz - nz), 0], i * 12);
      for (let q = 0; q < 4; q++) this.c.set([cut * k, snow * k, q % 2 ? 1 : -1, rough ? 1 : 0], i * 16 + q * 4);
    }
    flush() {
      if (!this.n && !this.fade.visible) return;
      this.geo.setDrawRange(0, this.n * 6); this.geo.attributes.position.needsUpdate = this.geo.attributes.ink.needsUpdate = true;
      const old = this.r.getRenderTarget(), ac = this.r.autoClear; this.r.autoClear = false; this.r.setRenderTarget(this.rt); this.r.render(this.scene, this.cam); this.r.setRenderTarget(old); this.r.autoClear = ac; this.n = 0; this.fade.visible = false;
    }
    /** Clean ice with the marks of a warm-up on it. */
    fresh(k = 1) {
      const old = this.r.getRenderTarget(); this.r.setRenderTarget(this.rt); this.r.setClearColor(0, 0); this.r.clear(); this.r.setRenderTarget(old); this.last.clear(); this.n = 0;
      const r = F.stream(4177);
      for (let i = 0; i < 620 * k; i++) {
        let x = r.range(-29, 29), z = r.range(-12, 12), a = r.range(0, 6.28), b = r.range(-0.35, 0.35) * (r() < 0.3 ? 2.2 : 1); const n = 5 + Math.floor(r() * 16), c = r.range(0.10, 0.42);
        for (let j = 0; j < n; j++) { const nx = x + Math.sin(a) * 0.6, nz = z + Math.cos(a) * 0.6; if (K.boards(nx, nz).d < 0.3) break; this.line(x, z, nx, nz, 0.012, c * Math.sin(Math.PI * (j + 1) / (n + 1)), 0); x = nx; z = nz; a += b * 0.6; }
      }
      for (const s of [-1, 1]) for (let i = 0; i < 90 * k; i++) { const x = s * (K.GOAL - r.range(0.1, 1.9)), z = r.range(-1.6, 1.6), a = r.range(-0.6, 0.6); this.line(x, z, x + Math.sin(a) * 0.3, z + Math.cos(a) * 0.5, 0.03, 0.25, 0.10, 1); }
      for (const d of K.DOTS) for (let i = 0; i < 14 * k; i++) { const a = r.range(0, 6.28), q = r.range(0.3, 1.2); this.line(d.x + Math.sin(a) * q, d.z + Math.cos(a) * q, d.x + Math.sin(a + 0.5) * q, d.z + Math.cos(a + 0.5) * q, 0.014, 0.4, 0.05); }
      this.flush();
    }
    /** One blade's position this step. */
    blade(id, x, z, on, side, k) {
      const p = this.last.get(id); if (!on) { this.last.delete(id); return; }
      if (!p) { this.last.set(id, [x, z]); return; }
      const d = Math.hypot(x - p[0], z - p[1]); if (d > 2) { p[0] = x; p[1] = z; return; } if (d < 0.10) return;
      if (side > 0.25) this.line(p[0], p[1], x, z, 0.07 + 0.22 * side, 0.26 * k, 0.55 * k * side, 1); else this.line(p[0], p[1], x, z, 0.015, 0.50 * k, 0.03);
      p[0] = x; p[1] = z;
    }
    step(dt) { this.age += dt; if (this.age > 5) { this.age = 0; this.fade.visible = true; } }
  }

  /** The mirror picture: the scene seen from under the ice. */
  class Mirror {
    constructor(scale) { this.scale = scale; this.cam = new T3.PerspectiveCamera(); this.cam.layers.set(0); this.cam.layers.enable(F.LAYER.LIGHT); this.mat = new T3.Matrix4(); this.rt = new T3.WebGLRenderTarget(8, 8, { type: T3.HalfFloatType, generateMipmaps: true, minFilter: T3.LinearMipmapLinearFilter, magFilter: T3.LinearFilter }); }
    size(w, h) { this.rt.setSize(Math.max(8, Math.round(w * this.scale)), Math.max(8, Math.round(h * this.scale))); }
    aim(cam) {
      const c = this.cam, e = cam.matrixWorld.elements, d = new T3.Vector3(-e[8], e[9], -e[10]), u = new T3.Vector3(e[4], -e[5], e[6]);
      c.position.set(e[12], -e[13], e[14]); c.up.copy(u); c.lookAt(d.add(c.position)); c.near = cam.near; c.far = cam.far; c.updateMatrixWorld(); c.projectionMatrix.copy(cam.projectionMatrix); c.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
      this.mat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    }
  }

  const SHAPES = `
    varying vec3 vW; uniform sampler2D tMarks, tArt, tMirror, tGrain; uniform mat4 uMirror; uniform vec3 uAmb, uFlash; uniform float uGloss, uTime, uCuts, uPlain; uniform vec4 uGoal; uniform vec4 uArt[7], uCell[7];
    float w1(float d, float px){ return 1.-smoothstep(-px, px, d); }             // inside a shape, one pixel soft
    float bar(float x, float a, float px){ return w1(abs(x)-a, px); }
    /** Paint at p (metres): colour, and how much of it. */
    vec4 lines(vec2 p, float px){
      vec2 a = abs(p); vec3 RED = vec3(.62,.018,.045), BLUE = vec3(.012,.085,.46); vec4 c = vec4(0.);
      #define INK(m, k) c = mix(c, vec4(k, 1.), m)
      // crease: pale blue with a red edge
      vec2 g = vec2(${K.GOAL.toFixed(3)}-a.x, a.y); float cr = max(length(g)-1.83, max(g.y-1.22, -g.x)); INK(w1(cr, px)*.80, vec3(.20,.52,.80)); INK(w1(abs(cr+.025)-.0254, px)*step(-.03, g.x), RED);
      INK(bar(a.x-27.13, .0254, px), RED);                                       // goal lines
      { float t = clamp((a.x-27.13)/3.35, 0., 1.); INK(w1(abs(a.y-mix(3.35,4.27,t))-.0254, px)*step(27.13, a.x), RED); } // the goalie's corner lines
      INK(bar(a.x-7.7725, .1524, px), BLUE); INK(bar(a.x, .1524, px), RED);      // blue lines and the red line
      INK(bar(a.x, .028, px)*bar(fract(p.y/.61)-.5, .30, px/.61), vec3(.92));
      { float r = length(p); INK(w1(abs(r-4.57)-.0254, px), BLUE); INK(w1(r-.1524, px), BLUE); }
      { float r = length(p-vec2(0., 12.95)); INK(w1(abs(r-3.05)-.0254, px), RED); }       // the officials' half circle
      { vec2 q = a-vec2(21.03, 6.71), b = abs(q); float r = length(q); INK(w1(abs(r-4.57)-.0254, px), RED);
        INK(w1(max(abs(r-.28)-.025, -1.), px), RED); INK(w1(max(r-.255, b.x-.18), px), RED);
        INK(w1(max(abs(b.x-.85)-.0254, abs(b.y-4.90)-.305), px), RED);
        INK(w1(min(max(abs(b.y-.2286)-.0254, abs(b.x-1.22)-.61), max(abs(b.x-.61)-.0254, abs(b.y-.686)-.457)), px), RED); }
      { vec2 q = a-vec2(6.10, 6.71); float r = length(q); INK(w1(abs(r-.28)-.025, px), RED); INK(w1(max(r-.255, abs(q.x)-.18), px), RED); }
      return c;
    }`;

  F.Ice = class {
    constructor(renderer, scene, q, reflect) {
      this.marks = new Marks(renderer, q.marks); this.mirror = new Mirror(q.mirror || 0.25); this.on = q.mirror > 0;
      const s = new T3.Shape(), l = K.L + 0.05, w = K.W + 0.05, r = K.R; s.moveTo(-l + r, -w); s.lineTo(l - r, -w); s.absarc(l - r, -w + r, r, -Math.PI / 2, 0); s.lineTo(l, w - r); s.absarc(l - r, w - r, r, 0, Math.PI / 2); s.lineTo(-l + r, w); s.absarc(-l + r, w - r, r, Math.PI / 2, Math.PI); s.lineTo(-l, -w + r); s.absarc(-l + r, -w + r, r, Math.PI, Math.PI * 1.5);
      const g = new T3.ShapeGeometry(s, 24); g.rotateX(-Math.PI / 2);
      // a small tile of fine old scratches and frost, for close views: red cuts, green blotches
      const c = L.canvas(1024, 1024), x = c.getContext('2d'), rand = F.stream(99); x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 1024); x.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 260; i++) { const r2 = rand.range(8, 90), px = rand.range(0, 1024), py = rand.range(0, 1024), gr = x.createRadialGradient(px, py, 0, px, py, r2), v = Math.floor(rand.range(4, 22)); gr.addColorStop(0, `rgb(0,${v},0)`); gr.addColorStop(1, 'rgb(0,0,0)'); x.fillStyle = gr; for (const ox of [-1024, 0, 1024]) for (const oy of [-1024, 0, 1024]) { x.setTransform(1, 0, 0, 1, ox, oy); x.fillRect(px - r2, py - r2, r2 * 2, r2 * 2); } }
      for (let i = 0; i < 520; i++) { const px = rand.range(0, 1024), py = rand.range(0, 1024), a = rand.range(0, 6.28), len = rand.range(60, 460), b = rand.range(-0.8, 0.8); x.strokeStyle = `rgba(${Math.floor(rand.range(40, 190))},0,0,1)`; x.lineWidth = rand.range(0.6, 1.6); for (const ox of [-1024, 0, 1024]) for (const oy of [-1024, 0, 1024]) { x.setTransform(1, 0, 0, 1, ox, oy); x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(a) * len / 2 - Math.sin(a) * len * b * 0.3, py + Math.sin(a) * len / 2 + Math.cos(a) * len * b * 0.3, px + Math.cos(a) * len, py + Math.sin(a) * len); x.stroke(); } }
      const grain = L.tex(c, { repeat: true });
      this.u = { tMarks: { value: this.marks.rt.texture }, tMirror: { value: this.mirror.rt.texture }, tGrain: { value: grain }, tArt: { value: null }, uMirror: { value: this.mirror.mat }, uAmb: { value: new T3.Color(0.67, 0.69, 0.71) }, uFlash: { value: new T3.Color(0, 0, 0) }, uGloss: { value: this.on ? 1 : 0 }, uTime: { value: 0 }, uCuts: { value: 1 }, uPlain: { value: 0 }, uGoal: { value: new T3.Vector4() }, uArt: { value: Array.from({ length: 7 }, () => new T3.Vector4(99, 0, 1, 1)) }, uCell: { value: Array.from({ length: 7 }, () => new T3.Vector4()) } };
      const m = (this.mat = new T3.MeshLambertMaterial({ color: '#fff' }));
      m.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, this.u); if (reflect) Object.assign(sh.uniforms, reflect.u);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + SHAPES + (reflect ? reflect.glsl : '')).replace('#include <map_fragment>', `
          vec3 view = normalize(cameraPosition - vW); vec2 deep = vW.xz - view.xz/max(view.y,.12)*.016;             // the paint lies under the surface
          vec2 fw = fwidth(vW.xz); float px = max(.0012, max(fw.x, fw.y)*.62);
          vec2 tw = vec2(textureSize(tMarks, 0)); vec2 mu = vec2((vW.x+${EX.toFixed(1)})/${(EX * 2).toFixed(1)}, (${EZ.toFixed(1)}-vW.z)/${(EZ * 2).toFixed(1)}); vec2 mk = texture2D(tMarks, mu, -.6).rg; mk *= 1. + vec2(1.5, .4)*smoothstep(.008, .026, px); /* thin lines would drown in the distance */ vec2 gr = texture2D(tGrain, vW.xz/2.7).rg, g2 = texture2D(tGrain, vW.zx/9.1+.37).rg;
          float near = smoothstep(.030, .004, px), cut = clamp(mk.r*1.35*uCuts + gr.r*.30*near + g2.r*.16*smoothstep(.09,.02,px), 0., 1.), snow = clamp(mk.g + gr.g*.6*near, 0., 1.);
          vec2 rim = vec2(1./tw.x, -1./tw.y)*.7; float relief = (mk.r - texture2D(tMarks, mu + rim).r)*smoothstep(.012, .003, px)*uCuts; // up close a groove has a bright and a dark side
          vec3 base = mix(vec3(.775,.835,.875), vec3(.735,.800,.845), g2.g*4.);
          vec4 ink = lines(deep, px*1.15);
          for (int i = 0; i < 7; i++) { vec4 a = uArt[i]; vec2 q = (deep-a.xy)/a.zw; if (abs(q.x) < .5 && abs(q.y) < .5) { vec4 t = textureGrad(tArt, uCell[i].xy + (vec2(q.x,-q.y)+.5)*uCell[i].zw, dFdx(vW.xz)*vec2(1.,-1.)/a.zw*uCell[i].zw, dFdy(vW.xz)*vec2(1.,-1.)/a.zw*uCell[i].zw); if (ink.a < .99) ink = vec4(mix(t.rgb/max(t.a,.001), ink.rgb, ink.a), max(ink.a, t.a*.92)); } }
          vec2 worn = textureLod(tMarks, mu, 5.).rg; float keep = ink.a*smoothstep(.22, .62, max(worn.r*1.35*uCuts, worn.g)); cut *= 1.-.58*keep; snow *= 1.-.52*keep; // paint lies under the ice: however chewed up the top gets, it shows
          base = mix(base, ink.rgb*vec3(.93,.97,1.), ink.a*.93);
          base = mix(base, vec3(.955,.975,.990), cut*.80); base *= 1.-clamp(relief, 0., 1.)*.55; base = mix(base, vec3(.965,.980,.992), snow*.90);
          if (uPlain > 0.) { float g = dot(mix(vec3(.60), vec3(.93), clamp(cut*.62 + snow*.8, 0., 1.)), vec3(.3333))*(1. - clamp(relief, 0., 1.)*.55)*(.92 + .5*g2.g); base = mix(base, vec3(g*.62)*vec3(.98, 1., 1.02), uPlain); } // the photo studio: bare grey ice
          diffuseColor.rgb = base;`).replace('#include <lights_fragment_maps>', '/* its own ambient light below */').replace('#include <envmap_fragment>', `
          { float edge = min(13.0-abs(vW.z), 30.5-abs(vW.x)); vec3 amb = uAmb*(.90+.10*smoothstep(-1.,5.,edge));
            outgoingLight += diffuseColor.rgb*(amb + uFlash);
            float gd = length(vW.xz-uGoal.xy); outgoingLight += diffuseColor.rgb*vec3(1.,.05,.03)*uGoal.z*exp(-gd*gd/14.);
            if (uGloss > 0.) {
              vec4 s = uMirror*vec4(vW, 1.); vec2 suv = s.xy/s.w; float c = clamp(view.y, 0., 1.), fr = .030 + .97*pow(1.-c, 5.), dist = length(cameraPosition-vW);
              vec2 wob = (vec2(gr.r, g2.r)-.12)*.012*near + (vec2(gr.g, g2.g)-.03)*.10*min(1., 3./dist);
              float blur = 1.1 + 2.2*(snow+cut*.5) + 1.2*(1.-near); vec3 r = vec3(0.); float tq = 0.;
              for (int i = 0; i < 6; i++) { float o = float(i)/5., wt = 1.-.75*o; r += min(textureLod(tMirror, suv + wob + vec2(0., (o-.25)*.030*(1.+blur*.3)), blur+o*1.6).rgb, vec3(6.))*wt; tq += wt; }
              r /= tq;
              ${reflect ? 'vec4 seen = seenBy(vW + vec3(0., .008, 0.), reflect(-view, normalize(vec3(wob.x*1.6, 1., wob.y*1.6))), 9., .28, .7 + 1.6*(snow + cut*.5)); r = mix(r, seen.rgb, seen.a*.92);' : ''}
              float k = min(1., fr*1.05 + .030)*(1.-.75*snow)*(1.-.30*cut);
              outgoingLight = outgoingLight*(1.-k*.75) + r*k;
            }
          }`);
      };
      this.mesh = new T3.Mesh(g, m); this.mesh.receiveShadow = true; this.mesh.matrixAutoUpdate = false; this.mesh.layers.set(F.LAYER.MAIN); this.mesh.name = 'ice'; scene.add(this.mesh);
    }
    /** The home club's art under the ice. */
    paint(team, arena) {
      const c = L.canvas(2048, 1536), g = c.getContext('2d'), k = team.home; g.clearRect(0, 0, 2048, 1536);
      L.crest(g, team.crest, k, 512, 512, 490, { line: L.lum(k.base) < 0.2 ? L.mix(k.trim, '#ffffff', 0.15) : k.line });
      const text = (t, x, y, w, h, col, font) => { g.fillStyle = col; let f = h; g.font = `${font || 'italic 800'} ${f}px ${L.FONT}`; const m = g.measureText(t).width; if (m > w) { f *= w / m; g.font = `${font || 'italic 800'} ${f}px ${L.FONT}`; } g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y); };
      text(team.city.toUpperCase(), 1536, 130, 960, 210, k.base === '#12161a' ? '#1c2a2d' : k.base); text(team.name.toUpperCase(), 1536, 380, 960, 210, L.lum(k.trim) > 0.75 ? L.mix(k.trim, k.base, 0.45) : k.trim);
      text(arena.toUpperCase(), 1536, 640, 960, 170, '#2b3a49', '700'); text('FULL STRENGTH', 1536, 890, 960, 190, '#39495a');
      this.tex && this.tex.dispose(); this.tex = L.tex(c, { color: true, aniso: L.maxAniso }); this.tex.premultiplyAlpha = false; this.u.tArt.value = this.tex;
      const cell = (x, y, w, h) => [x / 2048, 1 - (y + h) / 1536, w / 2048, h / 1536], set = (i, x, z, w, h, q) => { this.u.uArt.value[i].set(x, z, w, h); this.u.uCell.value[i].set(...q); };
      set(0, 0, 0, 7.6, 7.6, cell(0, 0, 1024, 1024));
      set(1, -4.1, -9.6, 5.2, 1.28, cell(1024, 10, 1024, 250)); set(2, 4.1, -9.6, 5.2, 1.28, cell(1024, 260, 1024, 250)); set(3, -4.1, 9.6, 5.2, 1.28, cell(1024, 10, 1024, 250)); set(4, 4.1, 9.6, 5.2, 1.28, cell(1024, 260, 1024, 250));
      set(5, -15.0, 0, 6.2, 1.55, cell(1024, 515, 1024, 250)); set(6, 15.0, 0, 6.2, 1.55, cell(1024, 765, 1024, 250));
    }
    /** After each step: blades cut, stops scrape. */
    cut(film, dt) {
      const m = this.marks, f = film.now, A = F.A, S = F.S; m.step(dt); this.u.uCuts.value = F.tune.cuts; if (film.count < 2 || film.last.cut !== f.cut) { m.last.clear(); return; }
      for (let i = 0; i < f.n; i++) {
        const o = i * A.N, d = f.data, h = d[o + 2], c = Math.cos(h), s = Math.sin(h), p = f.who[i], sp = Math.hypot(p.vx, p.vz), down = p.down && p.down.k > 0.3;
        for (let q = 0; q < 2; q++) {
          const a = o + A.SPEC + (q ? S.AR : S.AL), y = d[a + 1], bx = d[a], bz = d[a + 2], yaw = h + d[o + A.SPEC + (q ? S.FR : S.FL)], x = d[o] + c * bx + s * bz, z = d[o + 1] - s * bx + c * bz;
          const off = sp > 0.8 ? Math.abs(Math.sin(Math.atan2(p.vx, p.vz) - yaw)) : 0; // blade across the motion scrapes
          m.blade(f.key[i] * 2 + q, x, z, !down && y < 0.215, p.stop && Math.abs(p.stop) > 0.3 ? off : off > 0.75 ? (off - 0.6) * 0.8 : 0, 0.75 + 0.35 * Math.abs(p.cross || 0) + 0.3 * (p.drive || 0));
        }
      }
    }
  };
})(globalThis.FSH);
