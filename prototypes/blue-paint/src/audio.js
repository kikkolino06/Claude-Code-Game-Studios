// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does stopping a puck through the mask feel tense and fair?
// Date: 2026-12-29
//
// Every sound is synthesised here with Web Audio; there are no sound files. Each takes the
// context, an output and a start time, so the same code plays live and renders offline.
(function () {
  'use strict';
  const noise = new WeakMap();
  function noiseBuffer(ac) {
    let b = noise.get(ac);
    if (!b) {
      b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = b.getChannelData(0);
      let s = 12345;
      for (let i = 0; i < d.length; i++) { s = (s * 1103515245 + 12345) % 2147483648; d[i] = s / 1073741824 - 1; }
      noise.set(ac, b);
    }
    return b;
  }
  function env(ac, out, t, peak, attack, dur) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(out);
    return g;
  }
  function burst(ac, out, t, type, freq, q, peak, dur, attack = 0.002) {
    const s = ac.createBufferSource(); s.buffer = noiseBuffer(ac); s.loop = true;
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    s.connect(f).connect(env(ac, out, t, peak, attack, dur));
    s.start(t); s.stop(t + dur + 0.02);
  }
  function note(ac, out, t, type, freq, peak, dur, to, attack = 0.003) {
    const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    o.connect(env(ac, out, t, peak, attack, dur));
    o.start(t); o.stop(t + dur + 0.02);
  }

  const S = {
    shot(a, o, t, k) { burst(a, o, t, 'highpass', 1600, 0.7, 0.5 * k, 0.09); note(a, o, t, 'triangle', 190, 0.35 * k, 0.10, 90); },
    glove(a, o, t) { burst(a, o, t, 'bandpass', 900, 0.9, 0.95, 0.11); note(a, o, t, 'sine', 170, 0.8, 0.14, 70); },
    pad(a, o, t) { burst(a, o, t, 'lowpass', 520, 0.8, 1.0, 0.16); note(a, o, t, 'sine', 105, 0.9, 0.18, 55); },
    blocker(a, o, t) { burst(a, o, t, 'bandpass', 1900, 2.2, 0.9, 0.09); note(a, o, t, 'square', 320, 0.18, 0.07, 160); },
    stick(a, o, t) { burst(a, o, t, 'bandpass', 2600, 4, 0.8, 0.06); note(a, o, t, 'triangle', 640, 0.3, 0.06, 380); },
    body(a, o, t) { burst(a, o, t, 'lowpass', 300, 0.7, 0.9, 0.12); },
    mask(a, o, t) { note(a, o, t, 'triangle', 1250, 0.45, 0.22, 1050); burst(a, o, t, 'bandpass', 3200, 3, 0.6, 0.06); },
    ice(a, o, t) { burst(a, o, t, 'bandpass', 700, 1.2, 0.18, 0.05); },
    ping(a, o, t) { for (const [f, g, d] of [[1780, 0.55, 1.1], [2710, 0.30, 0.8], [4230, 0.16, 0.5]]) note(a, o, t, 'sine', f, g, d); burst(a, o, t, 'highpass', 3000, 1, 0.4, 0.04); },
    boards(a, o, t) { burst(a, o, t, 'lowpass', 240, 1.5, 0.8, 0.22); },
    net(a, o, t) { burst(a, o, t, 'bandpass', 420, 0.8, 0.4, 0.25, 0.02); },
    horn(a, o, t) { for (const f of [146.8, 185, 220, 293.7]) { note(a, o, t, 'sawtooth', f, 0.11, 1.9, f * 0.995, 0.06); } },
    whistle(a, o, t) { note(a, o, t, 'square', 2850, 0.07, 0.35, 2810, 0.01); note(a, o, t, 'sine', 3120, 0.14, 0.35, 3060, 0.01); },
    cheer(a, o, t) { burst(a, o, t, 'bandpass', 950, 0.5, 0.45, 2.2, 0.35); burst(a, o, t, 'bandpass', 1900, 0.8, 0.18, 1.8, 0.4); },
    groan(a, o, t) { burst(a, o, t, 'lowpass', 430, 1.2, 0.5, 1.5, 0.25); },
    scrape(a, o, t, k) { burst(a, o, t, 'highpass', 4200, 0.6, 0.12 * k, 0.22, 0.03); },
    pass(a, o, t) { burst(a, o, t, 'bandpass', 2100, 3, 0.35, 0.05); },
    click(a, o, t) { note(a, o, t, 'triangle', 760, 0.18, 0.05, 980); },
  };

  function play(name, ac, out, t, k = 1) { if (S[name]) S[name](ac, out, t, k); }

  // the arena's murmur: a quiet looped bed under everything
  function crowd(ac, out, t = ac.currentTime) {
    const s = ac.createBufferSource(); s.buffer = noiseBuffer(ac); s.loop = true;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = 0.45;
    const g = ac.createGain(); g.gain.value = 0.045;
    s.connect(f).connect(g).connect(out);
    s.start(t);
    return { source: s, gain: g };
  }

  globalThis.BlueAudio = { play, crowd, names: Object.keys(S) };
})();
