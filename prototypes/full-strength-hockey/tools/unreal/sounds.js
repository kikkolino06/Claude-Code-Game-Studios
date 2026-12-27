// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// Every sound of the game as a file for the Unreal version: node sounds.js <out: ../../unreal/Content/Data>   (needs Playwright and Chromium)
// Sound/*.wav: sticks, boards, whistle, horns, the crowd and the shouts, 16 bits. faces.bin: what NVIDIA's Audio2Face made of
// each shout, 52 face shapes a frame (read from ../../unreal/Speech/*.csv). rest.txt: where every bone is when nobody moves.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { pathToFileURL } = require('url'), OUT = path.resolve(process.argv[2] || 'data'), SPEECH = path.join(__dirname, '../../unreal/Speech'); fs.mkdirSync(path.join(OUT, 'Sound'), { recursive: true });
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', e => { console.log(e.stack); process.exitCode = 1; });
  await p.goto(pathToFileURL(path.join(__dirname, '../../index.html')).href + '?manual=1&render=cheap'); await p.waitForFunction(() => window.game && game.sound, null, { timeout: 40000 });
  const list = await p.evaluate(() => {
    const s = new FSH.Sound(); s.ac = { createBuffer: (n, len, rate) => { const d = Array.from({ length: n }, () => new Float32Array(len)); return { rate, d, getChannelData: i => d[i] }; } }; s.loop = () => {}; for (const q of s.plan()) void q;
    const out = {}, put = (n, x) => { const l = x.d[0].length, c = x.d.length, w = new Int16Array(l * c); for (let k = 0; k < c; k++) for (let i = 0; i < l; i++) w[i * c + k] = Math.max(-32767, Math.min(32767, Math.round(x.d[k][i] * 32767))); const u = new Uint8Array(w.buffer); let t = ''; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); out[n] = { rate: x.rate, c, d: btoa(t) }; };
    for (const n in s.buf) put(n, s.buf[n]); for (const n in s.words) put(n, s.words[n]); return out;
  });
  const rest = await p.evaluate(() => { const D = FSH.DATA.models.rest; return FSH.BONES.map(b => [b, ...D[b].o, ...D[b].f].join(' ')).join('\n'); }); await b.close();
  for (const n in list) { const { rate, c, d } = list[n], x = Buffer.from(d, 'base64'), h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + x.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(c, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * c * 2, 28); h.writeUInt16LE(c * 2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(x.length, 40); fs.writeFileSync(path.join(OUT, 'Sound', n + '.wav'), Buffer.concat([h, x])); }
  fs.writeFileSync(path.join(OUT, 'rest.txt'), '# PROTOTYPE - NOT FOR PRODUCTION\n# Question: Is a match more fun when what a player can do depends on where their head is looking?\n# Date: 2026-12-27\n# bone, its place in metres, then the three axes of its frame\n' + rest + '\n');
  const u16 = v => { const q = Buffer.alloc(2); q.writeUInt16LE(v); return q; }, parts = [], files = fs.readdirSync(SPEECH).filter(f => f.endsWith('.csv')).sort(), rate = 30; // frames a second, as Audio2Face wrote them
  for (const f of files) {
    const rows = fs.readFileSync(path.join(SPEECH, f), 'utf8').trim().split(/\r?\n/).map(l => l.split(',')), id = f.slice(0, -4), body = rows.slice(1);
    parts.push(u16(id.length), Buffer.from(id), u16(body.length), Buffer.from(body.flatMap(r => r.slice(2, 54).map(v => Math.max(0, Math.min(255, Math.round(+v * 255)))))));
  }
  fs.writeFileSync(path.join(OUT, 'faces.bin'), Buffer.concat([Buffer.from('FSHF'), u16(rate), u16(files.length), ...parts])); console.log(Object.keys(list).length, 'sounds,', files.length, 'faces at', rate, 'frames a second');
})();
