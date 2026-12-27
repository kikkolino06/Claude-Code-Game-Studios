// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// Things in the air: snow from the blades, chips from sticks and posts, water from the bottle,
// a glove or a stick thrown up at the end, and confetti for a win.
(function (F) {
  const T3 = globalThis.THREE, { M } = F, L = F.Look;
  F.Spray = class {
    constructor(scene, q) {
      const n = (this.cap = q.detail < 0.6 ? 260 : 1400); this.i = 0; this.live = 0; this.r = F.stream(8); this.k = q.detail < 0.6 ? 0.25 : 1;
      this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.a = new Float32Array(n * 4); this.c = new Float32Array(n * 3); // a: age, life, size, kind (0 snow, 1 chip, 2 paper)
      const g = (this.g = new T3.InstancedBufferGeometry()); g.setAttribute('position', new T3.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]);
      this.at = new T3.InstancedBufferAttribute(this.p, 3).setUsage(T3.DynamicDrawUsage); this.ao = new T3.InstancedBufferAttribute(this.a, 4).setUsage(T3.DynamicDrawUsage); this.co = new T3.InstancedBufferAttribute(this.c, 3).setUsage(T3.DynamicDrawUsage); this.vo = new T3.InstancedBufferAttribute(this.v, 3).setUsage(T3.DynamicDrawUsage);
      g.setAttribute('at', this.at); g.setAttribute('age', this.ao); g.setAttribute('tone', this.co); g.setAttribute('vel', this.vo); g.instanceCount = n;
      this.m = new T3.Mesh(g, new T3.ShaderMaterial({ transparent: true, depthWrite: false, side: T3.DoubleSide,
        vertexShader: `attribute vec3 at, tone, vel; attribute vec4 age; varying vec2 u; varying vec4 c; varying float kd;
          void main(){ float t = age.x/max(age.y,.001); if (t >= 1.) { gl_Position = vec4(2.); return; } u = position.xy*2.; kd = age.w; vec4 m = viewMatrix*vec4(at, 1.);
            float s = age.z*(kd < .5 ? 1.+2.6*t : 1.); vec2 q = position.xy*s; vec3 vv = (viewMatrix*vec4(vel, 0.)).xyz; if (kd < 1.5) { float l = length(vv.xy); if (l > .3) { vec2 d = vv.xy/l; q = mat2(d, vec2(-d.y, d.x))*vec2(q.x*(1.+min(l,9.)*.10), q.y); } }
            else { float a = age.x*7.+at.x*9.; q = vec2(q.x*cos(a), q.y*cos(a*1.3+1.)); }
            m.xy += q; c = vec4(tone, kd < .5 ? .34*(1.-t)*smoothstep(0.,.06,t) : 1.-smoothstep(.8,1.,t)); gl_Position = projectionMatrix*m; }`,
        fragmentShader: `varying vec2 u; varying vec4 c; varying float kd; void main(){ float a = c.a; if (kd < 1.5) a *= smoothstep(1., kd < .5 ? 0. : .6, dot(u,u)); if (a < .004) discard; gl_FragColor = vec4(c.rgb, a); }` }));
      this.m.frustumCulled = false; this.m.renderOrder = 9; this.m.layers.set(1); scene.add(this.m); this.clear();
    }
    clear() { this.a.fill(0); for (let i = 0; i < this.cap; i++) this.a[i * 4 + 1] = 0; this.ao.needsUpdate = true; }
    add(x, y, z, vx, vy, vz, life, size, kind, r = 0.86, g = 0.91, b = 0.96) { const i = this.i; this.i = (i + 1) % this.cap; this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.a.set([0, life, size, kind], i * 4); this.c.set([r, g, b], i * 3); }
    /** Snow off a blade: from (x,z), thrown towards (dx,dz), k strength 0..1. */
    snow(x, z, dx, dz, k) {
      const r = this.r, n = Math.round((3 + 12 * k) * this.k + r() * 0.9);
      for (let i = 0; i < n; i++) { const s = r.range(0.5, 1) * (1.2 + 5.2 * k), sp = r.range(-0.45, 0.45); this.add(x + r.range(-0.08, 0.08), 0.02, z + r.range(-0.08, 0.08), (dx * Math.cos(sp) - dz * Math.sin(sp)) * s, r.range(0.4, 2.7) * (0.4 + 0.8 * k), (dz * Math.cos(sp) + dx * Math.sin(sp)) * s, r.range(0.22, 0.60), r.range(0.05, 0.13) * (0.7 + 0.8 * k), 0); }
    }
    /** Hard little pieces where something struck. */
    chips(x, y, z, n, s, col = [0.9, 0.95, 1]) { const r = this.r; for (let i = 0; i < n * this.k; i++) this.add(x, y, z, r.range(-1, 1) * s, r.range(0.1, 1) * s, r.range(-1, 1) * s, r.range(0.25, 0.6), r.range(0.008, 0.022), 1, ...col); }
    /** Paper from the roof in the winner's colours. */
    confetti(cols, n = 500) { const r = this.r; for (let i = 0; i < n * this.k; i++) { const c = new T3.Color(cols[i % cols.length]); this.add(r.range(-22, 22), r.range(9, 17), r.range(-11, 11), r.range(-0.4, 0.4), -0.6, r.range(-0.4, 0.4), r.range(9, 16), r.range(0.05, 0.09), 2, c.r, c.g, c.b); } }
    update(dt) {
      const { p, v, a, cap } = this; let live = 0;
      for (let i = 0; i < cap; i++) { const q = i * 4, k = i * 3; if (a[q] >= a[q + 1]) continue; a[q] += dt; live++; const kd = a[q + 3], drag = kd < 0.5 ? 3.2 : kd < 1.5 ? 0.4 : 1.6; v[k] -= v[k] * drag * dt; v[k + 2] -= v[k + 2] * drag * dt; v[k + 1] += (kd < 1.5 ? -(kd < 0.5 ? 5.5 : 9.8) : -0.9 - v[k + 1] * 1.2) * dt; p[k] += v[k] * dt; p[k + 1] = Math.max(0.01, p[k + 1] + v[k + 1] * dt); p[k + 2] += v[k + 2] * dt; if (p[k + 1] <= 0.011 && kd < 1.5) { v[k] *= 0.8; v[k + 2] *= 0.8; v[k + 1] = 0; } }
      this.live = live; this.m.visible = live > 0; if (live) { this.at.needsUpdate = this.ao.needsUpdate = this.co.needsUpdate = this.vo.needsUpdate = true; }
    }
  };
})(globalThis.FSH);
