// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// Reflections found on the screen. The last picture is kept with how far away each point was;
// anything shiny sends a ray through it and takes the colour of what the ray meets, so boards,
// glass and the ice under a skate show the players as they really look that moment. A ray that
// leaves the picture falls back on the building's light, and on the ice on its mirror picture.
(function (F) {
  const T3 = globalThis.THREE, FX = globalThis.FX;
  if (!FX) return;

  /** Keeps the drawn scene (before lens and grade) and one over its depth, half size: on a flat surface that runs straight from pixel to pixel. */
  class Keep extends FX.Pass {
    constructor(camera, R) {
      super('Keep', new T3.Scene(), new T3.Camera()); this.needsSwap = false; this.needsDepthTexture = true; this.eye = camera; this.R = R;
      this.fullscreenMaterial = new T3.ShaderMaterial({ glslVersion: T3.GLSL3, depthTest: false, depthWrite: false, blending: T3.NoBlending, toneMapped: false,
        uniforms: { tIn: { value: null }, tDepth: { value: null }, uNear: { value: new T3.Vector2(0.1, 160) } },
        vertexShader: 'out vec2 vU; void main(){ vU = position.xy*.5+.5; gl_Position = vec4(position.xy, 1., 1.); }',
        fragmentShader: `in vec2 vU; uniform sampler2D tIn, tDepth; uniform vec2 uNear; layout(location = 0) out highp vec4 oSeen; layout(location = 1) out highp vec4 oFar;
          float near(ivec2 p){ float d = texelFetch(tDepth, min(p, textureSize(tDepth, 0) - 1), 0).r; return (uNear.y - d*(uNear.y-uNear.x))/(uNear.x*uNear.y); }
          void main(){ ivec2 p = ivec2(gl_FragCoord.xy)*2; vec4 n = vec4(near(p), near(p + ivec2(1,0)), near(p + ivec2(0,1)), near(p + 1)); float a = min(min(n.x, n.y), min(n.z, n.w)), b = max(max(n.x, n.y), max(n.z, n.w)); oFar = vec4(b < a*1.12 ? dot(n, vec4(.25)) : b, 0., 0., 1.); oSeen = vec4(min(texture(tIn, vU).rgb, vec3(12.)), 1.); }` });
    }
    setDepthTexture(t) { this.fullscreenMaterial.uniforms.tDepth.value = t; }
    render(renderer, input) {
      const u = this.fullscreenMaterial.uniforms, c = this.eye; u.tIn.value = input.texture; u.uNear.value.set(c.near, c.far);
      renderer.setRenderTarget(this.R.rt); renderer.render(this.scene, this.camera); this.R.kept(c);
    }
    setSize(w, h) { this.R.rt.setSize(Math.max(8, w >> 1), Math.max(8, h >> 1)); }
  }

  F.Reflect = class {
    constructor(steps) {
      this.steps = steps; const rt = (this.rt = new T3.WebGLRenderTarget(8, 8, { count: 2, type: T3.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: T3.LinearMipmapLinearFilter, magFilter: T3.LinearFilter }));
      const far = rt.textures[1]; far.format = T3.RedFormat; far.type = T3.HalfFloatType; far.generateMipmaps = false; far.minFilter = far.magFilter = T3.LinearFilter;
      this.u = { tSeen: { value: rt.textures[0] }, tFar: { value: far }, uSeen: { value: new T3.Matrix4() }, uRay: { value: new T3.Vector2(0, 0) } }; this.have = false; this.n = 0;
    }
    pass(camera) { return new Keep(camera, this); }
    kept(c) { this.u.uSeen.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); this.have = true; this.n = (this.n + 1) % 64; this.u.uRay.value.y = this.n * 0.618034 % 1; }
    /** Shiny things look for reflections only in the main picture, never while the mirror is drawn. */
    on(yes) { this.u.uRay.value.x = yes && this.have ? 1 : 0; }
    /** Forget the last picture: the camera is somewhere else now. */
    forget() { this.have = false; }
    /** The search, for any shader. p and r in the world; far: metres to look; fat: how thick things are taken to be; blur: how rough the surface. Returns colour and how sure. */
    get glsl() {
      return `uniform sampler2D tSeen, tFar; uniform mat4 uSeen; uniform vec2 uRay;
      vec4 seenBy(vec3 p, vec3 r, float reach, float fat, float blur) {
        if (uRay.x < .5) return vec4(0.);
        float j = fract(52.9829189*fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))) + uRay.y), last = 0.;
        for (int i = 0; i < ${this.steps}; i++) {
          float k = (float(i) + .55 + .45*j)/${this.steps.toFixed(1)}, t = reach*k*k + .008; vec4 c = uSeen*vec4(p + r*t, 1.); if (c.w < .08) break;
          vec2 uv = c.xy/c.w*.5 + .5; if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) break;
          float far = 1./max(textureLod(tFar, uv, 0.).r, .001), gap = c.w - far; if (r.y > 0. && cameraPosition.y + (p.y + r.y*t - cameraPosition.y)*far/c.w < .035) gap = 0.; // the ice does not mirror itself
          if (gap > .004 + c.w*.0016 && gap < fat + (t - last)*.9) {
            float a = last, b = t; for (int q = 0; q < 5; q++) { float m = .5*(a + b); c = uSeen*vec4(p + r*m, 1.); uv = c.xy/c.w*.5 + .5; if (c.w*textureLod(tFar, uv, 0.).r > 1.) b = m; else a = m; }
            float n0 = textureLod(tFar, uv, 0.).r, n1 = texelFetch(tFar, ivec2(uv*vec2(textureSize(tFar, 0))), 0).r; c = uSeen*vec4(p + r*b, 1.); if (abs(n0 - n1) > .03*n1 || abs(c.w*n1 - 1.) > .06) { last = t; continue; } // the rim of something: what lies there is anybody's guess
            vec2 e = smoothstep(vec2(0.), vec2(.09), uv)*smoothstep(vec2(0.), vec2(.09), 1. - uv);
            return vec4(min(textureLod(tSeen, uv, clamp(blur*(.45 + t*.45), 0., 3.)).rgb, vec3(7.)), e.x*e.y*(1. - smoothstep(.75, 1., k)));
          }
          last = t;
        }
        return vec4(0.);
      }`;
    }
    /** Give a standard material these reflections where its own would come from the building's picture. */
    shine(mat, reach = 7, fat = 0.35, gain = 1) {
      const was = mat.onBeforeCompile, key = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '', id = mat.type + reach + fat + gain;
      mat.onBeforeCompile = (s, r) => {
        was && was.call(mat, s, r); Object.assign(s.uniforms, this.u);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + this.glsl).replace('#include <lights_fragment_maps>', T3.ShaderChunk.lights_fragment_maps + `
          #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
          { vec3 at = cameraPosition + (vec4(-vViewPosition, 0.)*viewMatrix).xyz, nW = inverseTransformDirection(geometryNormal, viewMatrix), inW = normalize(at - cameraPosition); vec4 seen = seenBy(at + nW*.012, reflect(inW, nW), ${reach.toFixed(2)}, ${fat.toFixed(2)}, material.roughness*5.);
            float sure = seen.a*(1. - smoothstep(.45, .75, material.roughness))*(1. - smoothstep(8., 17., length(vViewPosition))); // from far away one sees no faces in the glass
            radiance = mix(radiance, seen.rgb*${gain.toFixed(2)}, sure);
            #ifdef USE_CLEARCOAT
              clearcoatRadiance = mix(clearcoatRadiance, seen.rgb, sure);
            #endif
          }
          #endif`);
      };
      const old = was ? key() : ''; mat.customProgramCacheKey = () => 'shine' + id + this.steps + old + (was ? was.toString().length : 0); return mat;
    }
  };
})(globalThis.FSH);
