// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// Light on the ice that helps the person playing: a ring under his skater with his legs in it,
// the wedge his head is looking into, a mark on the men he has seen coming, and one under the
// team-mate his pass would find.
(function (F) {
  const T3 = globalThis.THREE, { M, tune } = F;
  const R = 6.4;
  F.Guides = class {
    constructor(scene) {
      const flat = r => new T3.CircleGeometry(r, 40).rotateX(-Math.PI / 2);
      this.men = [0, 1].map(() => {
        const u = { col: { value: new T3.Color() }, look: { value: new T3.Vector4() }, body: { value: new T3.Vector4() }, danger: { value: 0 }, time: { value: 0 } };
        const m = new T3.Mesh(flat(R), new T3.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: 'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }', fragmentShader: `
          varying vec2 p; uniform vec3 col; uniform vec4 look, body; uniform float danger, time; // look: yaw, half sharp, half wide, strength; body: heading, legs, has, up
          float wr(float a){ return mod(a+9.42478, 6.28319)-3.14159; }
          void main(){ float r = length(p), a = atan(p.x, p.y), e = fwidth(r)*1.2; vec4 c = vec4(0.);
            float ring = smoothstep(.62-e, .62+e, r)*(1.-smoothstep(.71-e, .71+e, r)), leg = step(abs(wr(a-body.x-3.14159)), 3.14159*body.y);
            vec3 rc = mix(col*.35, col, leg); rc = mix(rc, vec3(1.,.12,.06), danger*(.5+.5*sin(time*18.)));
            float tip = 1.-smoothstep(0., e*1.5, abs(wr(a-body.x))*r - max(0., (.92-r))*.75); tip *= step(.72, r)*step(r, .93);
            float d = abs(wr(a-look.x)), fall = smoothstep(.75, 1.1, r)*(1.-smoothstep(${(R * 0.35).toFixed(2)}, ${R.toFixed(2)}, r)), w = .55*(1.-smoothstep(look.y-.05, look.y+.05, d)) + .45*(1.-smoothstep(look.z-.12, look.z+.06, d));
            float wed = w*fall*look.w; c = vec4(mix(col, vec3(1.), .35), wed*.38); float k = max(ring*.95, tip*.95); c = mix(c, vec4(rc, 1.), k); if (c.a < .003) discard; gl_FragColor = vec4(c.rgb*.9, c.a*.9); }` }));
        m.layers.set(F.LAYER.MAIN); m.renderOrder = 1; m.frustumCulled = false; m.visible = false; m.position.y = 0.006; scene.add(m); return m;
      });
      this.spots = Array.from({ length: 10 }, () => {
        const m = new T3.Mesh(flat(1), new T3.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { col: { value: new T3.Color() }, k: { value: new T3.Vector3() } }, vertexShader: 'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }', fragmentShader: `
          varying vec2 p; uniform vec3 col, k; void main(){ float r = length(p), e = fwidth(r)*1.2, a = atan(p.y, p.x); float w = smoothstep(.72-e,.72+e,r)*(1.-smoothstep(.86-e,.86+e,r)); if (k.x > .5) w *= step(.0, sin(a*6.+k.y)); float g = (1.-smoothstep(0., .8, r))*.16*k.z; gl_FragColor = vec4(col, (w*.92+g)*k.z); }` }));
        m.layers.set(F.LAYER.MAIN); m.renderOrder = 1; m.visible = false; m.position.y = 0.007; m.frustumCulled = false; scene.add(m); return m;
      }); this.t = 0;
    }
    hide() { for (const m of this.men) m.visible = false; for (const m of this.spots) m.visible = false; }
    /** users: the match's users; find(key): the drawn figure; W: the match. */
    update(W, find, cols, dt, on, inHelmet) {
      this.t += dt; this.hide(); if (!on) return; let n = 0;
      const spot = (q, col, dash, k, size) => { if (n >= this.spots.length || !q) return; const m = this.spots[n++], u = m.material.uniforms; m.visible = true; m.position.x = q.x; m.position.z = q.z; m.scale.setScalar(size); u.col.value.set(col); u.k.value.set(dash ? 1 : 0, this.t * (dash ? 3 : 0), k); };
      W.users.forEach((u, i) => {
        const p = u.p, q = p && find(p.key); if (!q || u.auto) return; const m = this.men[i], s = m.material.uniforms; m.visible = !inHelmet; m.position.x = q.x; m.position.z = q.z;
        s.col.value.set(cols[i]); const yaw = q.h + q.look.yaw; s.look.value.set(yaw, tune.focusAngle * Math.PI / 180, Math.min(3.1, tune.seeAngle * Math.PI / 180), tune.sightCone * (u.in.look ? 1.5 : 1)); s.body.value.set(q.h, M.sat(p.legs), W.puck.owner === p ? 1 : 0, u.in.look ? 1 : 0); s.time.value = this.t;
        const near = (u.marks || []).filter(t => t.t < 1.1 && !t.seen); s.danger.value = near.length && W.phase === 'play' ? M.sat(1.3 - near[0].t) : 0;
        if (W.phase !== 'play') return;
        for (const t of (u.marks || []).slice(0, 4)) if (t.seen && t.t < 2.2) spot(find(t.q.key), '#ff4a33', true, M.sat((2.4 - t.t) * 0.8), 0.95);
        if (W.puck.owner === p && u.mate) spot(find(u.mate.key), F.lastSaw(p, u.mate, W) < 0.8 ? '#ffffff' : '#9aa7b4', F.lastSaw(p, u.mate, W) >= 0.8, 0.8, 0.95);
      });
    }
  };
})(globalThis.FSH);
