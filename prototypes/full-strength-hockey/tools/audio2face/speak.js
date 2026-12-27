// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
// Write every shout of the game as a recording: node speak.js <out-dir>
'use strict';
const fs = require('fs'), path = require('path'), G = path.join(__dirname, '..', '..'), out = process.argv[2];
globalThis.window = globalThis;
for (const f of ['config.js', 'js/core.js', 'js/voice.js']) (0, eval)(fs.readFileSync(path.join(G, f), 'utf8'));
const F = globalThis.FSH, rate = F.VOICE_RATE; fs.mkdirSync(out, { recursive: true });
for (const w in F.WORDS) for (let v = 0; v < 3; v++) {
  const x = F.recording(w, v), b = Buffer.alloc(44 + x.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40);
  x.forEach((s, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), 44 + i * 2)); fs.writeFileSync(path.join(out, `${w}${v}.wav`), b);
}
