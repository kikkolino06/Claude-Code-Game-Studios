// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// The air of the building. Light from every bank of lamps is scattered on its way to the eye: a
// little by the air itself, more blue than red (Rayleigh), and more by the fine cold mist that
// lies over the ice, mostly forwards (Mie). Walked through a few steps at a time on a small
// picture, then laid over the sharp one along its edges.
(function (F) {
  const T3 = globalThis.THREE, FX = globalThis.FX;
  if (!FX) return;

  F.Air = class extends FX.Pass {
    constructor(camera, steps, part) {
      super('Air', new T3.Scene(), new T3.Camera()); this.needsSwap = false; this.needsDepthTexture = true; this.eye = camera; this.part = part;
      const rt = () => new T3.WebGLRenderTarget(8, 8, { type: T3.HalfFloatType, depthBuffer: false }); this.raw = rt(); this.rt = rt();
      this.walk = new T3.ShaderMaterial({ depthTest: false, depthWrite: false, blending: T3.NoBlending, toneMapped: false, defines: { STEPS: steps },
        uniforms: { tDepth: { value: null }, uNear: { value: new T3.Vector2(0.1, 160) }, uTan: { value: new T3.Vector2() }, uEye: { value: new T3.Matrix4() }, uTime: { value: 0 }, uMist: { value: 1 }, uGoal: { value: new T3.Vector4() }, uShow: { value: new T3.Color(0, 0, 0) } },
        vertexShader: 'varying vec2 vU; void main(){ vU = position.xy*.5+.5; gl_Position = vec4(position.xy, 1., 1.); }',
        fragmentShader: `varying vec2 vU; uniform sampler2D tDepth; uniform vec2 uNear, uTan; uniform mat4 uEye; uniform float uTime, uMist; uniform vec4 uGoal; uniform vec3 uShow;
          const vec3 RAY = vec3(.00012, .00027, .00066); const float MIE = .0011; // per metre: clean air made visible, and mist
          float h3(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y)*p.z); }
          float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f *= f*(3. - 2.*f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
          float mie(float c){ const float g = .62; return .0796*(1. - g*g)/pow(1. + g*g - 2.*g*c, 1.5); }
          void main(){
            float z = texture2D(tDepth, vU).r, far = min(uNear.x*uNear.y/(uNear.y - z*(uNear.y - uNear.x)), 78.); vec2 s = (vU*2. - 1.)*uTan; vec3 d = vec3(s, -1.); far *= length(d);
            vec3 o = uEye[3].xyz, r = normalize(mat3(uEye)*d); float j = fract(52.9829189*fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))));
            // nothing to walk through above the lamps, and none outside the building
            float a = 0., b = far; if (r.y > .001) b = min(b, (22.4 - o.y)/r.y); b = max(b, a); float dt = (b - a)/float(STEPS); vec3 T = vec3(1.), I = vec3(0.);
            for (int i = 0; i < STEPS; i++) {
              vec3 p = o + r*(a + (float(i) + j)*dt); float in0 = smoothstep(54., 34., abs(p.x))*smoothstep(48., 26., abs(p.z));
              float cold = exp(-max(p.y, 0.)*.75)*smoothstep(31.5, 29., abs(p.x))*smoothstep(14., 12.6, abs(p.z)), drift = n3(p*vec3(.33, .8, .33) + vec3(uTime*.10, -uTime*.03, uTime*.07));
              float mist = MIE*uMist*(in0*(.75 + .5*drift) + cold*3.4*smoothstep(.25, .85, drift)); vec3 air = RAY*uMist*in0, out3 = air + mist;
              vec3 L = vec3(0.);
              for (int k = -1; k <= 1; k++) for (int q = -1; q <= 1; q += 2) { // the banks nearest this point, one row each side
                vec3 bank = vec3(clamp(floor((p.x + 26.)/6.5 + .5) + float(k), 0., 8.)*6.5 - 26., 21.1, float(q)*8.5), v = bank - p; float l2 = dot(v, v), l = sqrt(l2), down = v.y/l, cone = smoothstep(.875, .985, down);
                if (cone <= 0. || (k != 0 && (p.x < -29.25 || p.x > 29.25))) continue; float c = dot(r, v)/l; L += vec3(1., .985, .95)*cone*(air*.0597*(1. + c*c) + mist*mie(c))*(2100./(l2 + 14.)); }
              L += vec3(.55, .68, .86)*out3*.42; // what the ice, the seats and the screens throw back
              { vec3 v = vec3(uGoal.x, 3.1, uGoal.y) - p; L += vec3(1., .05, .03)*uGoal.z*mist*26./(1. + dot(v, v)*.55); } L += uShow*out3*2.2;
              vec3 t = exp(-out3*dt); I += T*L*dt; T *= t; }
            gl_FragColor = vec4(I, dot(T, vec3(.3333)));
          }` });
      // each ray starts a little further on than its neighbours; sixteen of them together make one smooth one
      this.soft = new T3.ShaderMaterial({ depthTest: false, depthWrite: false, blending: T3.NoBlending, toneMapped: false, uniforms: { tIn: { value: null }, tDepth: { value: null }, uPx: { value: new T3.Vector2() }, uNear: { value: new T3.Vector2(0.1, 160) } }, vertexShader: this.walk.vertexShader,
        fragmentShader: `varying vec2 vU; uniform sampler2D tIn, tDepth; uniform vec2 uPx, uNear; float far(vec2 u){ return uNear.x*uNear.y/(uNear.y - texture2D(tDepth, u).r*(uNear.y - uNear.x)); }
          void main(){ float z = far(vU), q = 0.; vec4 s = vec4(0.); for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { vec2 u = vU + (vec2(float(x), float(y)) - 1.5)*uPx; float w = exp(-min(30., abs(far(u) - z)/(.4 + .05*z)*2.)) + 1e-4; s += texture2D(tIn, u)*w; q += w; } gl_FragColor = s/q; }` });
      this.fullscreenMaterial = this.walk;
    }
    setDepthTexture(t) { this.walk.uniforms.tDepth.value = this.soft.uniforms.tDepth.value = t; }
    render(renderer) {
      const u = this.walk.uniforms, c = this.eye, e = c.projectionMatrixInverse.elements; u.uNear.value.set(c.near, c.far); u.uTan.value.set(e[0], e[5]); u.uEye.value.copy(c.matrixWorld);
      this.fullscreenMaterial = this.walk; renderer.setRenderTarget(this.raw); renderer.render(this.scene, this.camera);
      const s = this.soft.uniforms; s.uNear.value.copy(u.uNear.value); s.tIn.value = this.raw.texture; s.uPx.value.set(1 / this.raw.width, 1 / this.raw.height); this.fullscreenMaterial = this.soft; renderer.setRenderTarget(this.rt); renderer.render(this.scene, this.camera);
    }
    setSize(w, h) { for (const t of [this.raw, this.rt]) t.setSize(Math.max(8, Math.round(w / this.part)), Math.max(8, Math.round(h / this.part))); }
  };
})(globalThis.FSH);
