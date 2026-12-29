// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does stopping a puck through the mask feel tense and fair?
// Date: 2026-12-29
//
// Records video clips of the game. The demo goalie plays (no person is at the controls);
// the game is stepped one frame at a time, each frame is photographed, and the sounds the
// game made are rendered offline with the game's own synthesiser and laid under them.
//
// Run from the game folder:  node tools/record_clips.js <out-folder> [clip names...]
// Needs Playwright (with Chromium) and ffmpeg.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const GAME = path.resolve(__dirname, '..', 'index.html');
const OUT = path.resolve(process.argv[2] || 'clips');
const ONLY = process.argv.slice(3);
const FPS = 24;
// the clips draw at High (no ambient occlusion): this machine has no graphics card
const LOOK = '&graphics=high';

// seconds: length; query: how the game starts; script: [second or condition, key]
const flying = n => `window.game.state.phase === 'flight' && window.game.state.attempts === ${n} && window.game.state.shot.t > 0.02`;
const CLIPS = [
  { name: '1-through-the-mask', seconds: 16, query: 'scene=play&demo=1&mode=match&speed=nhl&hand=left&seed=SEED_MASK' },
  { name: '2-diving-saves', seconds: 11, query: 'scene=play&demo=1&mode=match&speed=pro&hand=left&view=net&seed=SEED_MASK', script: [[flying(0), 'KeyQ'], [flying(1), 'KeyE']] },
  { name: '3-side-view-and-skeleton', seconds: 12, query: 'scene=play&demo=1&mode=match&speed=pro&hand=left&cam=broadcast&seed=SEED_MASK', script: [[6.5, 'KeyX']] },
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const open = async query => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    page.on('pageerror', e => console.log('PAGEERROR', e.message));
    await page.goto('file://' + GAME + '?manual=1&' + query + LOOK);
    await page.waitForFunction('window.game && window.game.ready', null, { timeout: 120000 });
    return page;
  };

  // a seed where the demo goalie handles the four warm-up shots, so the first clip shows saves
  let maskSeed = 1;
  {
    const page = await open('render=cheap&scene=play&demo=1&mode=match&speed=nhl&hand=left&seed=1');
    let best = -1;
    for (let seed = 1; seed <= 12; seed++) {
      await page.goto('file://' + GAME + `?manual=1&render=cheap&scene=play&demo=1&mode=match&speed=nhl&hand=left&seed=${seed}`);
      await page.waitForFunction('window.game && window.game.ready', null, { timeout: 120000 });
      const r = await page.evaluate(() => { for (let i = 0; i < 60 * 24; i++) window.game.step(1, false); const log = window.game.state.log; return { saves: log.filter(e => e.result === 'save').length, shots: log.length, catches: log.filter(e => e.part === 'catch').length }; });
      const score = r.saves * 3 + r.catches - (r.shots - r.saves) * 4;
      if (score > best) { best = score; maskSeed = seed; }
    }
    console.log('mask seed', maskSeed);
    await page.close();
  }

  for (const clip of CLIPS) {
    if (ONLY.length && !ONLY.includes(clip.name)) continue;
    const t0 = Date.now();
    const dir = fs.mkdtempSync(path.join(OUT, clip.name + '-frames-'));
    const page = await open(clip.query.replace('SEED_MASK', maskSeed));
    const frames = Math.round(clip.seconds * FPS), script = (clip.script || []).slice();
    const start = await page.evaluate(() => (window.game.events.length ? window.game.events[0].t : 0));
    let t = 0;
    for (let f = 0; f < frames; f++) {
      // an entry is due at its second, or as soon as its condition is true
      while (script.length && (typeof script[0][0] === 'number' ? f / FPS >= script[0][0] : await page.evaluate(c => eval(c), script[0][0]))) await page.evaluate(k => window.game.press(k), script.shift()[1]);
      // sway slowly across the front of the goalie, never round to the back
      if (clip.turn) await page.evaluate(([right, on]) => { window.game.hold('ArrowRight', right && on); window.game.hold('ArrowLeft', !right && on); }, [Math.floor((f / FPS + 1.5) / 3) % 2 === 0, f % 3 === 0]);
      // 60 simulation steps a second: 2 and 3 in turn make 24 frames
      await page.evaluate(n => window.game.step(n), f % 2 ? 3 : 2);
      await page.screenshot({ path: path.join(dir, String(f).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 90, timeout: 120000 });
      if (f % 48 === 0) console.log(clip.name, 'frame', f, '/', frames, Math.round((Date.now() - t0) / 1000) + 's');
    }
    // the sounds, rendered with the game's own synthesiser
    const wav = await page.evaluate(async ({ seconds }) => {
      const sr = 44100, ac = new OfflineAudioContext(1, Math.ceil(sr * seconds), sr);
      const out = ac.createGain(); out.gain.value = 1.0; out.connect(ac.destination);
      BlueAudio.crowd(ac, out, 0);
      for (const e of window.game.events) if (e.s !== 'click' && e.t < seconds) BlueAudio.play(e.s, ac, out, Math.max(0, e.t), e.k || 1);
      const data = (await ac.startRendering()).getChannelData(0);
      const buf = new DataView(new ArrayBuffer(44 + data.length * 2));
      const str = (o, s) => [...s].forEach((c, i) => buf.setUint8(o + i, c.charCodeAt(0)));
      str(0, 'RIFF'); buf.setUint32(4, 36 + data.length * 2, true); str(8, 'WAVEfmt '); buf.setUint32(16, 16, true);
      buf.setUint16(20, 1, true); buf.setUint16(22, 1, true); buf.setUint32(24, sr, true); buf.setUint32(28, sr * 2, true);
      buf.setUint16(32, 2, true); buf.setUint16(34, 16, true); str(36, 'data'); buf.setUint32(40, data.length * 2, true);
      for (let i = 0; i < data.length; i++) buf.setInt16(44 + i * 2, Math.max(-1, Math.min(1, data[i])) * 32767, true);
      let bin = ''; const u8 = new Uint8Array(buf.buffer);
      for (let i = 0; i < u8.length; i += 32768) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 32768));
      return btoa(bin);
    }, { seconds: clip.seconds });
    const wavPath = path.join(OUT, clip.name + '.wav');
    fs.writeFileSync(wavPath, Buffer.from(wav, 'base64'));
    const mp4 = path.join(OUT, clip.name + '.mp4');
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(dir, '%05d.jpg'), '-i', wavPath,
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '23', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', mp4]);
    console.log('WROTE', mp4, Math.round((Date.now() - t0) / 1000) + 's');
    await page.close();
  }
  await browser.close();
})();
