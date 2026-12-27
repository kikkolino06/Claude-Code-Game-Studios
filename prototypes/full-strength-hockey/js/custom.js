// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// What a person has made their own: goalie masks, goalie gear, club colours, names, crests and logos.
// Kept on this computer only. Also the paint shop: it lays patterns, crests, words and pictures on a
// mask along its own curves, so nothing is stretched wherever it is put.
(function (F) {
  const T3 = globalThis.THREE, { M } = F, L = F.Look, KEEP = 'fsh-club', D2R = Math.PI / 180;

  // ---- shapes, in a 200 x 200 box --------------------------------------------------------------------------
  F.SHAPES = {
    star: ['Star', 'M100 8L124 74L194 76L139 119L158 187L100 148L42 187L61 119L6 76L76 74Z'],
    bolt: ['Bolt', 'M122 4L40 112L92 112L70 196L164 80L108 80L148 4Z'],
    flame: ['Flame', 'M104 4C112 44 158 66 158 122C158 164 132 194 100 194C66 194 42 166 42 128C42 100 58 84 66 62C74 76 78 84 88 88C84 58 92 30 104 4ZM100 176C116 176 126 164 126 148C126 130 110 122 104 102C92 122 76 130 76 150C76 166 86 176 100 176Z'],
    crown: ['Crown', 'M14 60L56 104L100 34L144 104L186 60L170 166L30 166ZM30 174L170 174L170 188L30 188Z'],
    skull: ['Skull', 'M100 10C150 10 180 44 180 88C180 116 168 132 152 142L152 170L132 170L132 188L112 188L112 172L88 172L88 188L68 188L68 170L48 170L48 142C32 132 20 116 20 88C20 44 50 10 100 10ZM66 78A20 22 0 1 0 66.1 122A20 22 0 1 0 66 78ZM134 78A20 22 0 1 0 134.1 122A20 22 0 1 0 134 78ZM100 118L88 142L112 142Z'],
    fang: ['Teeth', 'M6 52C60 78 140 78 194 52L186 92C130 116 70 116 14 92ZM28 96L44 152L62 104ZM74 108L88 146L100 110ZM112 110L124 144L136 106ZM146 102L160 152L176 94Z'],
    eye: ['Eye', 'M4 112C40 62 100 44 196 58C172 112 118 150 66 146C40 144 18 132 4 112ZM106 62A34 34 0 1 0 106.1 62ZM106 74L116 98L106 124L96 98Z'],
    paw: ['Paw', 'M100 96C130 96 158 130 158 158C158 182 134 188 100 178C66 188 42 182 42 158C42 130 70 96 100 96ZM36 70A18 26 0 1 0 36.1 122A18 26 0 1 0 36 70ZM74 22A19 29 0 1 0 74.1 80A19 29 0 1 0 74 22ZM126 22A19 29 0 1 0 126.1 80A19 29 0 1 0 126 22ZM164 70A18 26 0 1 0 164.1 122A18 26 0 1 0 164 70Z'],
    claw: ['Claw marks', 'M44 8C60 70 54 130 24 194C44 132 44 72 44 8ZM92 4C110 70 102 136 70 198C92 132 92 70 92 4ZM140 4C158 70 150 136 118 198C140 132 140 70 140 4ZM184 10C198 66 192 124 164 186C184 126 184 70 184 10Z'],
    wing: ['Wing', 'M6 150C10 80 70 24 194 16C182 40 166 52 146 58C162 60 170 60 180 56C168 82 148 92 128 94C142 98 150 98 160 94C146 118 126 126 106 126C116 130 124 130 132 128C112 150 78 156 52 146C36 142 20 144 6 150Z'],
    sticks: ['Crossed sticks', 'M26 8L42 8L150 160L190 172L188 190L138 186L20 14ZM174 8L158 8L50 160L10 172L12 190L62 186L180 14Z'],
    snow: ['Snowflake', 'M93 4H107V40L128 22L137 33L107 58V88L133 73L139 35L153 37L149 64L180 46L187 58L156 76L181 87L175 100L140 86L114 100L140 114L175 100L181 113L156 124L187 142L180 154L149 136L153 163L139 165L133 127L107 112V142L137 167L128 178L107 160V196H93V160L72 178L63 167L93 142V112L67 127L61 165L47 163L51 136L20 154L13 142L44 124L19 113L25 100L60 114L86 100L60 86L25 100L19 87L44 76L13 58L20 46L51 64L47 37L61 35L67 73L93 88V58L63 33L72 22L93 40Z'],
    peak: ['Mountains', 'M4 176L74 40L104 98L128 62L196 176ZM74 40L52 84L66 78L76 90L88 78L96 84Z'],
    pine: ['Pine', 'M100 4L146 70H124L164 124H134L180 172H114V196H86V172H20L66 124H36L76 70H54Z'],
    anchor: ['Anchor', 'M100 6A24 24 0 0 1 112 51V74H142V90H112V164C140 160 158 144 164 122L148 126L172 92L190 130L178 128C168 168 138 190 100 196C62 190 32 168 22 128L10 130L28 92L52 126L36 122C42 144 60 160 88 164V90H58V74H88V51A24 24 0 0 1 100 6ZM100 20A10 10 0 1 0 100.1 20Z'],
    heart: ['Heart', 'M100 188C40 142 8 106 8 66C8 34 32 14 58 14C78 14 92 26 100 42C108 26 122 14 142 14C168 14 192 34 192 66C192 106 160 142 100 188Z'],
    shield: ['Shield', 'M100 6C128 22 158 28 186 28C190 102 168 160 100 196C32 160 10 102 14 28C42 28 72 22 100 6Z'],
    disc: ['Disc', 'M100 4A96 96 0 1 0 100.1 4Z'], ring: ['Ring', 'M100 4A96 96 0 1 0 100.1 4ZM100 24A76 76 0 1 1 99.9 24Z'],
    hex: ['Hexagon', 'M100 4L183 52V148L100 196L17 148V52Z'], gem: ['Diamond', 'M100 4L188 100L100 196L12 100Z'], bar: ['Bar', 'M4 78H196V122H4Z'], ribbon: ['Ribbon', 'M4 70L40 76V62C80 72 120 72 160 62V76L196 70L180 100L196 134L150 130V118C116 126 84 126 50 118V130L4 134L20 100Z'],
    chevron: ['Chevron', 'M4 50L100 120L196 50V104L100 176L4 104Z'], gear: ['Gear', 'M86 6H114L119 32L138 40L160 25L179 46L164 68L170 86L196 92V118L169 122L161 140L176 162L155 181L134 165L116 172L111 196H85L81 170L63 163L41 178L21 157L37 136L30 118L4 113V87L31 82L38 64L23 42L43 22L65 38L82 31ZM100 66A34 34 0 1 0 100.1 66Z'],
  };
  F.LETTERS = { broad: ['Broadcast', `800 {}px ${L.FONT}`], slant: ['Slanted', `italic 800 {}px ${L.FONT}`], block: ['Varsity', null], serif: ['Old style', '700 {}px Georgia, "Times New Roman", serif'], script: ['Script', 'italic 700 {}px "Brush Script MT", "Segoe Script", "Snell Roundhand", cursive'], mono: ['Stencil', '800 {}px "Stencil", "Courier New", monospace'] };
  F.PATTERNS = ['Plain', 'Halves', 'Fade', 'Side panels', 'Racing stripes', 'Flames', 'Waves', 'Scales', 'Camouflage', 'Carbon weave', 'Lightning', 'Cracked ice', 'Claws', 'Rays', 'Harlequin', 'Stars'];
  F.FINISH = { gloss: ['Gloss', 0.16, 0, 0], satin: ['Satin', 0.40, 0, 0], matte: ['Matt', 0.74, 0, 0], flake: ['Metal flake', 0.20, 0.25, 1], chrome: ['Chrome', 0.07, 1, 0], pearl: ['Pearl', 0.20, 0.15, 0.35] };

  // ---- what is kept -------------------------------------------------------------------------------------------
  const copy = o => JSON.parse(JSON.stringify(o));
  const C = (F.custom = { data: { v: 1, logos: [], clubs: {}, masks: {}, gear: {} }, pics: new Map(), kept: true, version: 0 });
  C.load = () => { try { const d = JSON.parse(localStorage.getItem(KEEP) || 'null'); if (d && d.v === 1) for (const k of ['logos', 'clubs', 'masks', 'gear']) if (d[k]) C.data[k] = d[k]; } catch (e) { /* a first visit, or a page that may not keep things */ } };
  C.save = () => { C.version++; try { localStorage.setItem(KEEP, JSON.stringify(C.data)); C.kept = true; } catch (e) { C.kept = false; } return C.kept; };
  /** The picture of an own logo, ready to draw, or null while it loads. */
  C.logo = id => { const l = C.data.logos.find(q => q.id === id); if (!l) return null; let p = C.pics.get(id); if (!p || p.src0 !== l.img) { p = new Image(); p.src0 = l.img; p.src = l.img; C.pics.set(id, p); } return p.complete && p.naturalWidth ? p : null; };
  C.ready = () => Promise.all(C.data.logos.map(l => { C.logo(l.id); const p = C.pics.get(l.id); return p.decode ? p.decode().catch(() => {}) : null; }));
  /** A fresh drawing is ready at once: the canvas stands in for the picture made from it. */
  const fresh = (l, canvas) => { canvas.src0 = l.img; canvas.complete = true; canvas.naturalWidth = canvas.width; canvas.naturalHeight = canvas.height; C.pics.set(l.id, canvas); };
  C.addLogo = (name, canvas) => { let id = 1; while (C.data.logos.some(l => l.id === 'L' + id)) id++; const l = { id: 'L' + id, name: name || 'Logo ' + id, img: canvas.toDataURL('image/png') }; C.data.logos.push(l); fresh(l, canvas); C.save(); return l; };
  /** A changed logo: new wherever it is worn. */
  C.setLogo = (l, canvas) => { l.img = canvas.toDataURL('image/png'); fresh(l, canvas); C.save(); };
  C.dropLogo = id => { C.data.logos = C.data.logos.filter(l => l.id !== id); C.pics.delete(id); for (const m of Object.values(C.data.masks)) m.layers = m.layers.filter(l => l.logo !== id); for (const c of Object.values(C.data.clubs)) if (c.crest === 'own:' + id) delete c.crest; C.save(); };

  // clubs: what was changed is laid over the club as it came
  const born = F.TEAMS.map(T => ({ id: T.id, city: T.city, name: T.name, crest: T.crest, home: copy(T.home), away: copy(T.away) }));
  F.clubCustom = () => F.TEAMS.forEach((T, i) => { const b = born[i], c = C.data.clubs[b.id] || {}; T.key = b.id; T.crest0 = b.crest; T.id = c.id || b.id; T.city = c.city || b.city; T.name = c.name || b.name; T.crest = c.crest && (!c.crest.startsWith('own:') || C.data.logos.some(l => 'own:' + l.id === c.crest)) ? c.crest : b.crest; T.home = Object.assign({}, b.home, c.home); T.away = Object.assign({}, b.away, c.away); });
  C.club = T => C.data.clubs[T.key] || (C.data.clubs[T.key] = {});
  C.reset = T => { delete C.data.clubs[T.key]; C.save(); F.clubCustom(); };

  // ---- masks -----------------------------------------------------------------------------------------------------
  // a layer sits at a (degrees round the mask, 0 is the front, + his left) and e (degrees up), size is its half width
  const layer = (kind, o) => Object.assign({ kind, a: 62, e: 8, size: 26, turn: 0, wide: 1, alpha: 1, both: true, flip: false }, o);
  F.newLayer = layer;
  /** What a goalie wears unless told otherwise: the acrobats like open eyes and a blade on the pads. */
  F.bornWires = info => (info && info.style === 'acro' ? 'cat' : 'bars'); F.bornPads = info => (info && info.style === 'acro' ? 'blade' : 'bands');
  F.WIRES = { bars: 'Straight bars', cat: 'Cat eye' };
  /** The mask a goalie comes with: his club's colours, crest and number, one design for each of the two. */
  F.bornMask = (T, i, info) => {
    const k = T.home, dark = L.lum(k.base) < 0.4, pat = { PVB: [6, 11], KFF: [5, 9], BBL: [12, 3], ASH: [4, 14], STA: [13, 2], DSK: [7, 10] }[T.key || T.id] || [3, 4];
    return { pattern: pat[i], scale: 1, colors: [k.base, k.trim, k.line], finish: i ? 'flake' : 'gloss', cage: i ? '#20242a' : '#d5dbe0', wires: F.bornWires(info), layers: [
      layer('crest', { club: T.key || T.id, a: 66, e: 6, size: 30 }),
      layer('text', { text: String(info.num), font: 'block', color: k.line, edge: dark ? k.trim : k.base, a: 0, e: -52, size: 15, both: false }),
      layer('text', { text: info.last.toUpperCase(), font: 'broad', color: k.line, edge: k.base, a: 180, e: 17, size: 25, both: false, bend: 0.16 }),
    ] };
  };
  const slot = (T, i) => (T.key || T.id) + '-' + i;
  /** The mask of goalie i of a club: the person's own, or the one he came with. */
  C.mask = (T, i) => C.data.masks[slot(T, i)] || F.bornMask(T, i, T.G[i]);
  C.setMask = (T, i, m) => { if (m) C.data.masks[slot(T, i)] = m; else delete C.data.masks[slot(T, i)]; C.save(); };
  C.gear = (T, i) => C.data.gear[slot(T, i)] || {};
  C.setGear = (T, i, g) => { if (g && Object.keys(g).length) C.data.gear[slot(T, i)] = g; else delete C.data.gear[slot(T, i)]; C.save(); };

  // ---- pictures for the layers --------------------------------------------------------------------------------------
  /** Draw a layer's picture on a canvas. Returns {c, w}: w is its width over its height. */
  F.layerArt = (l, T, px = 512) => {
    if (l.kind === 'text') {
      const s = (l.text || ' ').slice(0, 24), c = L.canvas(px * 2, px), g = c.getContext('2d'), f = F.LETTERS[l.font] || F.LETTERS.broad, W = px * 2, w = l.color2 ? 0 : 0;
      if (!f[1] && /^\d+$/.test(s)) { const h = Math.min(px * 0.78, W * 0.86 / (s.length * 0.68)); L.digits(g, s, W / 2, px / 2, h, l.color, l.edge || l.color, l.edge ? 9 : 0); return { c, w: 2 }; }
      let h = px * 0.62; const font = (f[1] || F.LETTERS.broad[1]); g.font = font.replace('{}', h); const m = g.measureText(s).width, k = Math.min(1.25, W * 0.86 / m); h *= k; g.font = font.replace('{}', h); g.textBaseline = 'middle'; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = h * 0.16; g.strokeStyle = l.edge || l.color; g.fillStyle = l.color;
      const b = l.bend || 0, put = (ch, x, y, r) => { g.save(); g.translate(x, y); g.rotate(r); if (l.edge) g.strokeText(ch, 0, 0); g.restore(); }, fill = (ch, x, y, r) => { g.save(); g.translate(x, y); g.rotate(r); g.fillText(ch, 0, 0); g.restore(); };
      if (Math.abs(b) < 0.02) { put(s, W / 2, px / 2, 0); fill(s, W / 2, px / 2, 0); } else for (const fn of [put, fill]) { const tot = m * k, R = tot / (b * 2.6); let x = -tot / 2; for (const ch of s) { const cw = g.measureText(ch).width, t = (x + cw / 2) / R; fn(ch, W / 2 + Math.sin(t) * R, px / 2 + (1 - Math.cos(t)) * R - b * px * 0.18, t); x += cw; } }
      return { c, w: 2 };
    }
    const c = L.canvas(px, px), g = c.getContext('2d');
    if (l.kind === 'crest') { const t = F.TEAMS.find(q => (q.key || q.id) === l.club) || T; L.crest(g, t.crest, t.home, px / 2, px / 2, px * 0.46); } else if (l.kind === 'shape') {
      const p = new Path2D((F.SHAPES[l.shape] || F.SHAPES.star)[1]); g.translate(px * 0.06, px * 0.06); g.scale(px * 0.88 / 200, px * 0.88 / 200); g.lineJoin = 'round'; if (l.edge) { g.strokeStyle = l.edge; g.lineWidth = 14; g.stroke(p); } g.fillStyle = l.color; g.fill(p, 'evenodd');
    } else if (l.kind === 'logo') { const p = C.logo(l.logo); if (p) { const k = Math.min(px / p.naturalWidth, px / p.naturalHeight) * 0.96; g.imageSmoothingQuality = 'high'; g.drawImage(p, (px - p.naturalWidth * k) / 2, (px - p.naturalHeight * k) / 2, p.naturalWidth * k, p.naturalHeight * k); } }
    return { c, w: 1 };
  };

  // ---- the paint shop ----------------------------------------------------------------------------------------------------
  F.MASK_C = [0, 1.546, 0.180]; F.MASK_R = [0.112, 0.184, 0.146];                       // the egg the mask is close to, in the model's space
  const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
  const DIR = `varying vec2 vUv; const float PI = 3.14159265; const vec3 R = vec3(${F.MASK_R.map(v => v.toFixed(3)).join()})/.142;
    vec3 dirOf(vec2 u){ float a = (u.x-.5)*2.*PI, e = (u.y-.5)*PI; return vec3(sin(a)*cos(e), sin(e), cos(a)*cos(e)); }`;
  const BASE = DIR + `
    uniform vec3 cA, cB, cC; uniform float uScale; uniform int uKind;
    float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); } float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
    float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
    float fbm(vec3 p){ return n3(p)*.53 + n3(p*2.03+7.)*.27 + n3(p*4.1+3.)*.14 + n3(p*8.3)*.06; }
    float on(float x){ float w = max(length(vec2(dFdx(x), dFdy(x)))*.75, 1e-5); return smoothstep(-w, w, x); }
    float star(vec2 p, float r){ const vec2 k1 = vec2(.809016994, -.587785252), k2 = vec2(-k1.x, k1.y); p.x = abs(p.x); p -= 2.*max(dot(k1, p), 0.)*k1; p -= 2.*max(dot(k2, p), 0.)*k2; p.x = abs(p.x); p.y -= r; vec2 ba = .45*vec2(-k1.y, k1.x) - vec2(0., 1.); float h = clamp(dot(p, ba)/dot(ba, ba), 0., r); return length(p - ba*h)*sign(p.y*ba.x - p.x*ba.y); }
    void main(){
      vec3 d = dirOf(vUv), p = d*R, q = vec3(abs(p.x), p.yz); float s = 1./uScale, a = atan(q.x, q.z), e = asin(clamp(d.y,-1.,1.)); vec3 c = cA;
      if (uKind == 1) { c = mix(cB, cA, on(p.x)); c = mix(c, cC, on(.035*uScale - q.x)); }
      else if (uKind == 2) { float g = smoothstep(-.75, .65, p.y + (fbm(p*26.)-.5)*.5*uScale); c = mix(cB, cA, g); }
      else if (uKind == 3) { float k = a - .72 - .22*sin(e*2.4+.6) + (uScale-1.)*.3; c = mix(cA, cB, on(k)); c = mix(c, cC, on(.055 - abs(k))); }
      else if (uKind == 4) { float w = .13*uScale; c = mix(cA, cC, on(w*1.75 - q.x)); c = mix(c, cA, on(w*1.38 - q.x)); c = mix(c, cB, on(w - q.x)); c = mix(c, cB, on(abs(a-1.45)-.0 < 0. ? 1. : .06*uScale - abs(p.y+.42 - .10*sin(a*3.)))); }
      else if (uKind == 5) { float t = p.y*5.2*s + p.z*1.2, tong = abs(fract(t*.5 + .16*sin(p.z*7.*s))-.5)*2., tip = pow(tong, .65), f = tip*.95 - (p.z + .46 + .16*sin(floor(t*.5)*2.7)) + .10*sin(p.z*13.+p.y*9.); c = mix(cA, cC, on(f)); c = mix(c, cB, on(f-.10)); c = mix(c, mix(cB, cC, .55), on(f-.42)*.8); }
      else if (uKind == 6) { for (int i = 0; i < 4; i++) { float fi = float(i), y = .06 - fi*.23*uScale, w = p.y - y - .085*uScale*(sin(a*5.2*s + fi*1.9) + .35*sin(a*10.4*s + fi*3.1)); vec3 k = mod(fi, 2.) < .5 ? cB : cA; c = mix(c, k, on(-w)); c = mix(c, cC, on(.018 - abs(w))); } }
      else if (uKind == 7) { vec2 u = vec2(a*3.6, e*5.4)*s; float row = floor(u.y); u.x += mod(row, 2.)*.5; vec2 f = vec2(fract(u.x)-.5, fract(u.y)); vec2 id = vec2(floor(u.x), row); float r = length(vec2(f.x, (f.y-1.)*.62)); float k = .56 - r; vec3 m = mix(cA, cB, .16 + .72*h1(id)); vec3 back = mix(cA, cB, .16 + .72*h1(vec2(floor(u.x+.5)-.5*0., row-1.))); c = mix(mix(back, cA, .3), m*(.70+.45*f.y), on(k)); c = mix(c, cC, on(.026 - abs(k))*.85); }
      else if (uKind == 8) { float n = fbm(p*4.2*s + 3.), m = fbm(p*4.6*s + 19.); c = mix(cA, cB, on(n-.50)); c = mix(c, cC, on(m-.60)); c = mix(c, cA*.35, on(fbm(p*5.*s+41.)-.64)); }
      else if (uKind == 9) { vec2 u = vec2(a*22., e*22.)*s; vec2 i = floor(u), f = fract(u); float tw = mod(i.x + i.y, 4.); float over = step(tw, 1.5); float k = over > .5 ? sin(f.x*PI) : sin(f.y*PI); vec3 dk = mix(cA, vec3(.02), .55); c = dk*(.55 + .75*k*(over > .5 ? 1. : .6)); float st = q.x; c = mix(c, cB, on(.10 - st)); c = mix(c, cC, on(.012 - abs(st - .13))); }
      else if (uKind == 10) { float z = 0., gl = 0.; for (int i = 0; i < 4; i++) { float fi = float(i), t = p.y*3.1*s + fi*.37, zig = (abs(fract(t)-.5)*2.-.5)*.24 + (abs(fract(t*2.7+fi)-.5)*2.-.5)*.10; float x = a - .45 - fi*.62 - zig, w = .055*(.45+.55*abs(sin(t*2.+fi))); z = max(z, on(w - abs(x))); gl = max(gl, exp(-abs(x)*9.)); } c = mix(cA, cB, gl*.75); c = mix(c, cC, z); }
      else if (uKind == 11) { vec3 u = p*4.4*s, i = floor(u), f = fract(u); float d1 = 9., d2 = 9.; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 o = vec3(x,y,z), r = o + vec3(h3(i+o), h3(i+o+17.), h3(i+o+31.)) - f; float l = dot(r,r); if (l < d1) { d2 = d1; d1 = l; } else if (l < d2) d2 = l; } float k = sqrt(d2)-sqrt(d1); c = mix(cA, cB, smoothstep(-.9,.9,p.y)*.8 + (fbm(p*9.)-.5)*.5); c = mix(c, cC, on(.035-k) + .45*exp(-k*14.)); }
      else if (uKind == 12) { float k = -9.; for (int i = 0; i < 4; i++) { float fi = float(i), x = a - .62 - fi*.24*uScale + p.y*.32, len = .62 - abs(fi-1.3)*.13; float in1 = 1.-pow((p.y-.05)/len, 2.), w = in1 > 0. ? .062*uScale*sqrt(in1) : -.05; k = max(k, w - abs(x + .02*sin(p.y*9.+fi))); } c = mix(cA, cC, on(k)); c = mix(c, cB, on(k-.016)); }
      else if (uKind == 13) { float r = atan(q.x, p.y + .55), n = 9.*s; float k = sin(r*n*2.); c = mix(cA, cB, on(k)); c = mix(c, cC, on(.10 - abs(k))); c = mix(c, cC, on(.20*uScale - length(vec2(q.x, p.y+.55)))); }
      else if (uKind == 14) { vec2 u = vec2(a*1.9 + e*1.3, a*1.9 - e*1.3)*s*1.6; vec2 i = floor(u), f = abs(fract(u)-.5); c = mix(cA, cB, step(.5, fract((i.x+i.y)*.5))); c = mix(c, cC, on(max(f.x, f.y) - .475)); }
      else if (uKind == 15) { c = mix(cA, cB, smoothstep(.9,-.9,p.y)*.7); for (int L0 = 0; L0 < 2; L0++) { float m = L0 == 0 ? 4. : 8.; vec2 u = vec2(a*m*.8, e*m)*s, i = floor(u), f = fract(u)-.5; float r = h1(i+float(L0)*9.); if (r > .42) { f -= (vec2(h1(i+3.), h1(i+7.))-.5)*.4; c = mix(c, cC, on(-star(f, .24*(.6+.6*r)))); } } }
      gl_FragColor = vec4(c, 1.);
    }`;
  const LAY = DIR + `
    uniform sampler2D tArt; uniform vec4 uAt; uniform vec4 uSize; uniform float uAlpha; // at: a, e, turn, mirror; size: half width, half height
    void main(){
      vec3 d = dirOf(vUv); float a = uAt.x, e = uAt.y; vec3 c = vec3(sin(a)*cos(e), sin(e), cos(a)*cos(e)), r = vec3(cos(a), 0., -sin(a)), u = vec3(-sin(a)*sin(e), cos(e), -cos(a)*sin(e));
      float k = clamp(dot(d, c), -1., 1.); if (k < -.5) discard; vec2 l = vec2(dot(d, r), dot(d, u)); float n = length(l); l *= n > 1e-5 ? acos(k)/n : 1.;
      l *= vec2(length(r*R), length(u*R)); float s = sin(uAt.z), q = cos(uAt.z); l = vec2(q*l.x + s*l.y, -s*l.x + q*l.y); l /= uSize.xy; l.x *= uAt.w;
      if (max(abs(l.x), abs(l.y)) > 1.) discard; vec4 t = texture2D(tArt, l*.5+.5); gl_FragColor = vec4(t.rgb, t.a*uAlpha); // straight alpha
    }`;
  F.Paint = class {
    constructor(renderer) {
      this.r = renderer; this.scene = new T3.Scene(); this.cam = new T3.Camera(); const quad = new T3.PlaneGeometry(2, 2);
      this.base = new T3.Mesh(quad, new T3.ShaderMaterial({ vertexShader: VERT, fragmentShader: BASE, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { cA: { value: new T3.Color() }, cB: { value: new T3.Color() }, cC: { value: new T3.Color() }, uScale: { value: 1 }, uKind: { value: 0 } } }));
      this.lay = new T3.Mesh(quad, new T3.ShaderMaterial({ vertexShader: VERT, fragmentShader: LAY, depthTest: false, depthWrite: false, toneMapped: false, transparent: true, blending: T3.CustomBlending, blendSrc: T3.SrcAlphaFactor, blendDst: T3.OneMinusSrcAlphaFactor, blendSrcAlpha: T3.OneFactor, blendDstAlpha: T3.OneFactor, uniforms: { tArt: { value: null }, uAt: { value: new T3.Vector4() }, uSize: { value: new T3.Vector4() }, uAlpha: { value: 1 } } }));
      for (const m of [this.base, this.lay]) { m.frustumCulled = false; this.scene.add(m); } this.art = new Map();
    }
    target(px = 1024) { return new T3.WebGLRenderTarget(px, px / 2, { type: T3.HalfFloatType, generateMipmaps: true, minFilter: T3.LinearMipmapLinearFilter, magFilter: T3.LinearFilter, wrapS: T3.RepeatWrapping, wrapT: T3.ClampToEdgeWrapping, depthBuffer: false, anisotropy: Math.min(8, L.maxAniso || 1) }); }
    picture(l, T) {
      const t = l.kind === 'crest' ? F.TEAMS.find(q => (q.key || q.id) === l.club) || T : null, key = JSON.stringify([l.kind, l.text, l.font, l.color, l.edge, l.bend, l.shape, l.logo, t && t.crest, t && t.home, l.logo && (C.logo(l.logo) || {}).src0, t && t.crest.startsWith('own:') && !!C.logo(t.crest.slice(4))]);
      let a = this.art.get(key); if (!a) { const q = F.layerArt(l, T); a = { t: L.tex(q.c, { color: true }), w: q.w }; a.t.premultiplyAlpha = false; this.art.set(key, a); if (this.art.size > 40) { const k = this.art.keys().next().value; this.art.get(k).t.dispose(); this.art.delete(k); } } return a;
    }
    /** Paint a mask into a target. */
    paint(rt, m, T) {
      const r = this.r, was = r.getRenderTarget(), auto = r.autoClear, u = this.base.material.uniforms, v = this.lay.material.uniforms, xr = r.shadowMap.autoUpdate; r.autoClear = false; r.shadowMap.autoUpdate = false; r.setRenderTarget(rt);
      [u.cA, u.cB, u.cC].forEach((c, i) => c.value.set(m.colors[i] || '#ffffff')); u.uScale.value = m.scale || 1; u.uKind.value = m.pattern | 0; this.base.visible = true; this.lay.visible = false; rt.texture.generateMipmaps = !m.layers.length; r.render(this.scene, this.cam); this.base.visible = false; this.lay.visible = true;
      const jobs = m.layers.filter(l => !l.hidden).flatMap(l => (l.both && Math.abs(l.a) > 4 && Math.abs(l.a) < 176 ? [1, -1] : [1]).map(s => [l, s]));
      jobs.forEach(([l, s], i) => { const p = this.picture(l, T), turn = l.turn * D2R * s, lean = l.kind === 'text' ? 1 : s; v.tArt.value = p.t; v.uAt.value.set(l.a * D2R * s, l.e * D2R, turn, (l.flip ? -1 : 1) * lean); const h = l.size * D2R * (l.kind === 'text' ? 1.35 : 1); v.uSize.value.set(h * (l.wide || 1), h / p.w, 0, 0); v.uAlpha.value = l.alpha === undefined ? 1 : l.alpha; rt.texture.generateMipmaps = i === jobs.length - 1; r.render(this.scene, this.cam); });
      rt.texture.generateMipmaps = true; r.setRenderTarget(was); r.autoClear = auto; r.shadowMap.autoUpdate = xr;
    }
    /** Small pictures of every pattern in a mask's colours, for the studio. */
    samples(m) {
      const r = this.r, n = F.PATTERNS.length, w = 256, h = 128, rt = this.small || (this.small = new T3.WebGLRenderTarget(w * 4, h * 4, { depthBuffer: false })), was = r.getRenderTarget(), auto = r.autoClear, sh = r.shadowMap.autoUpdate, u = this.base.material.uniforms; r.autoClear = false; r.shadowMap.autoUpdate = false; rt.scissorTest = true;
      [u.cA, u.cB, u.cC].forEach((c, i) => c.value.set(m.colors[i])); u.uScale.value = m.scale || 1; this.base.visible = true; this.lay.visible = false;
      for (let i = 0; i < n; i++) { u.uKind.value = i; rt.viewport.set((i % 4) * w, (i >> 2) * h, w, h); rt.scissor.copy(rt.viewport); r.setRenderTarget(rt); r.render(this.scene, this.cam); }
      const d = new Uint8Array(w * h * 64); r.readRenderTargetPixels(rt, 0, 0, w * 4, h * 4, d); r.setRenderTarget(was); r.autoClear = auto; r.shadowMap.autoUpdate = sh;
      // the left side of the mask, from the cheek to the ear; the forehead where the middle matters
      const g8 = Uint8Array.from({ length: 256 }, (_, i) => { const v = i / 255; return Math.round(255 * (v < 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)); }), cw = 92, ch = 62, c = L.canvas(cw, ch), g = c.getContext('2d'), out = [];
      for (let i = 0; i < n; i++) { const im = g.createImageData(cw, ch), front = [1, 4, 9, 13].includes(i), ox = (i % 4) * w + (front ? 82 : 136), oy = (i >> 2) * h + (front ? 50 : 36); for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const s = ((oy + ch - 1 - y) * w * 4 + ox + x) * 4, k = (y * cw + x) * 4; im.data[k] = g8[d[s]]; im.data[k + 1] = g8[d[s + 1]]; im.data[k + 2] = g8[d[s + 2]]; im.data[k + 3] = 255; } g.putImageData(im, 0, 0); out.push(c.toDataURL()); } return out;
    }
    dispose() { for (const a of this.art.values()) a.t.dispose(); this.base.geometry.dispose(); this.base.material.dispose(); this.lay.material.dispose(); }
  };

  C.load(); F.clubCustom();
})(globalThis.FSH);
