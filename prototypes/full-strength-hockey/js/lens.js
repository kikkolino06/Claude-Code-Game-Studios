// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// An anamorphic lens: it squeezes a wide picture onto the film and out again. Bright lamps draw
// long blue lines, blurred lights turn into upright ovals, straight lines bend a little at the
// sides, and colours part there, sideways only.
(function (F) {
  const T3 = globalThis.THREE, FX = globalThis.FX;
  if (!FX) return;
  const TRI = 'varying vec2 vU; void main(){ vU = position.xy*.5+.5; gl_Position = vec4(position.xy, 1., 1.); }';

  /** The lines of light: what is brighter than white, smeared along the picture in three strides. */
  F.Streaks = class extends FX.Pass {
    constructor() {
      super('Streaks', new T3.Scene(), new T3.Camera()); this.needsSwap = false; const rt = () => new T3.WebGLRenderTarget(8, 8, { type: T3.HalfFloatType, depthBuffer: false }); this.a = rt(); this.b = rt(); this.on = 1;
      const mat = (frag, u) => new T3.ShaderMaterial({ depthTest: false, depthWrite: false, blending: T3.NoBlending, toneMapped: false, uniforms: Object.assign({ tIn: { value: null }, uPx: { value: new T3.Vector2() } }, u), vertexShader: TRI, fragmentShader: 'varying vec2 vU; uniform sampler2D tIn; uniform vec2 uPx;\n' + frag });
      this.pick = mat(`void main(){ vec3 s = vec3(0.); for (int y = 0; y < 2; y++) for (int x = 0; x < 8; x++) { vec3 c = min(texture2D(tIn, vU + vec2(float(x) - 3.5, (float(y) - .5)*2.)*uPx).rgb, vec3(9.)); float l = max(c.r, max(c.g, c.b)); s += c*smoothstep(4.5, 8., l); } gl_FragColor = vec4(s/16., 1.); }`);
      this.smear = mat(`uniform float uStep; void main(){ vec3 s = vec3(0.); float q = 0.; for (int i = -7; i <= 7; i++) { float w = exp(-abs(float(i))*.46); s += texture2D(tIn, vU + vec2(float(i)*uStep*uPx.x, 0.)).rgb*w; q += w; } gl_FragColor = vec4(s/q, 1.); }`, { uStep: { value: 1 } });
    }
    get texture() { return this.a.texture; }
    render(renderer, input) {
      if (!this.on) return; const go = (m, from, to) => { this.fullscreenMaterial = m; m.uniforms.tIn.value = from; renderer.setRenderTarget(to); renderer.render(this.scene, this.camera); };
      this.pick.uniforms.uPx.value.set(1 / this.w, 1 / this.h); go(this.pick, input.texture, this.a); this.smear.uniforms.uPx.value.set(1 / this.a.width, 1 / this.a.height);
      let [x, y] = [this.a, this.b]; for (const s of [1, 2.4, 6]) { this.smear.uniforms.uStep.value = s; go(this.smear, x.texture, y); [x, y] = [y, x]; }
    }
    setSize(w, h) { this.w = w; this.h = h; for (const t of [this.a, this.b]) t.setSize(Math.max(8, w >> 3), Math.max(8, h >> 2)); }
  };

  /** Points of blurred light stand up as ovals. The library sets round ones each time its size changes. */
  F.oval = (dof, k) => { for (const n of ['bokehNearBasePass', 'bokehNearFillPass', 'bokehFarBasePass', 'bokehFarFillPass']) { const m = dof[n].fullscreenMaterial, t = m.uniforms.texelSize.value; if (!m.userData.round || m.userData.round.y !== t.y) m.userData.round = t.clone(); t.set(m.userData.round.x * (1 - 0.42 * k), m.userData.round.y * 1); m.scale = dof.bokehScale * (1 + 0.35 * k); } };

  // the bend at the sides: where a point of the page looks in the undistorted picture, and back
  const BEND = [0.085, 0.030], EDGE = 1 / (1 + BEND[0] * 0.25 + BEND[1] * 0.25);
  F.LENS_GLSL = `vec2 bent(vec2 uv, float k){ vec2 q = uv - .5; return .5 + q*mix(1., (1. + ${BEND[0]}*q.x*q.x*1. + ${BEND[1]}*q.y*q.y)*${EDGE.toFixed(6)}, k); }`;
  F.bend = (x, y, k) => { const f = 1 + ((1 + BEND[0] * x * x + BEND[1] * y * y) * EDGE - 1) * k; return [x * f, y * f]; };
  F.unbend = (x, y, k) => { let a = x, b = y; for (let i = 0; i < 4; i++) { const [p, q] = F.bend(a, b, k); a += x - p; b += y - q; } return [a, b]; };
})(globalThis.FSH);
