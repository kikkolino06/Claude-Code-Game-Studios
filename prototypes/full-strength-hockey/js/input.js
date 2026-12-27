// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// Keys, mouse and gamepads, turned into what a skater is asked to do. Keys go by their place on
// the keyboard (event.code), so any layout works; the mouse buttons count as keys.
(function (F) {
  const { M } = F, K = F.RINK;
  const one = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], shoot: ['Mouse0', 'KeyJ'], pass: ['Mouse2', 'KeyK'], check: ['Space', 'KeyL'], lift: ['KeyE', 'KeyI'], drop: ['KeyF', 'KeyO'], look: ['KeyQ', 'KeyU'], hustle: ['ShiftLeft', 'ShiftRight'], back: ['KeyC'], change: ['KeyR'], pull: ['KeyG'] };
  // two people on one keyboard: the left half and the right half
  const left = { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], shoot: ['KeyF', 'Mouse0'], pass: ['KeyG', 'Mouse2'], check: ['Space'], lift: ['KeyE'], drop: ['KeyT'], look: ['KeyQ'], hustle: ['ShiftLeft'], back: ['KeyC'], change: ['KeyR'], pull: ['KeyX'] };
  const right = { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], shoot: ['KeyK', 'Numpad1'], pass: ['KeyL', 'Numpad2'], check: ['Semicolon', 'Numpad3'], lift: ['KeyO', 'Numpad5'], drop: ['KeyI', 'Numpad6'], look: ['KeyU', 'Numpad4'], hustle: ['ShiftRight', 'Numpad0'], back: ['KeyJ', 'Numpad7'], change: ['BracketLeft', 'Numpad9'], pull: ['BracketRight', 'Numpad8'] };
  F.KEYS = { one, left, right };
  const PAD = { pass: [0], check: [1], shoot: [2, 7], lift: [3], look: [4], drop: [5], hustle: [6], change: [8], back: [10], pull: [12] };

  F.Input = class {
    constructor(canvas) { this.down = new Set(); this.hit = new Set(); this.mouse = { x: 0, y: 0, moved: false, on: false, t: 9 }; this.device = 'mouse'; this.canvas = canvas; this.pads = []; this.padHit = new Set(); this.padWas = {}; }
    listen(start) {
      const c = this.canvas; const typing = e => e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
      addEventListener('keydown', e => { start(); if (typing(e)) return; if (!e.repeat) { this.down.add(e.code); this.hit.add(e.code); if (/^Key[JKLIOU]$/.test(e.code)) this.device = 'keys'; } if (e.code === 'Space' || e.code.startsWith('Arrow') || e.code === 'Tab' && this.play) e.preventDefault(); });
      addEventListener('keyup', e => this.down.delete(e.code));
      c.addEventListener('pointerdown', e => { start(); this.track(e, true); const k = 'Mouse' + e.button; this.down.add(k); this.hit.add(k); this.device = 'mouse'; if (e.button !== 0) e.preventDefault(); });
      addEventListener('pointerup', e => this.down.delete('Mouse' + e.button)); addEventListener('pointermove', e => this.track(e)); c.addEventListener('contextmenu', e => e.preventDefault());
      addEventListener('blur', () => this.down.clear());
    }
    track(e, force) { const r = this.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, m = this.mouse; if (force || Math.abs(x - m.x) + Math.abs(y - m.y) > 3) { m.moved = true; m.t = 0; m.on = true; if (this.device !== 'mouse' && !force && Math.abs(x - m.x) + Math.abs(y - m.y) < 14) return; this.device = 'mouse'; } m.x = x; m.y = y; }
    is(code) { return this.down.has(code) || this.hit.has(code); }
    any(list) { for (const c of list) if (this.is(c)) return true; return false; }
    /** Gamepads, read once a frame. */
    poll() {
      let l = []; try { l = Array.from(navigator.getGamepads ? navigator.getGamepads() : []).filter(p => p && p.connected); } catch (e) { l = []; }
      this.pads = l; l.forEach((p, i) => { const w = this.padWas[i] || (this.padWas[i] = {}); p.buttons.forEach((b, n) => { const on = b.pressed || b.value > 0.4; if (on && !w[n]) { this.padHit.add(n); this.device = 'pad'; } w[n] = on; }); if (Math.hypot(p.axes[0] || 0, p.axes[1] || 0) > 0.5) this.device = 'pad'; });
    }
    after(dt) { this.hit.clear(); this.padHit.clear(); this.mouse.moved = false; this.mouse.t += dt; }
    /** Fill one person's wishes. o: {map, pad, mouse, view, heading} */
    fill(u, o) {
      const i = u.in, k = o.map; let x = (this.any(k.right) ? 1 : 0) - (this.any(k.left) ? 1 : 0), y = (this.any(k.up) ? 1 : 0) - (this.any(k.down) ? 1 : 0); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      for (const n of ['shoot', 'pass', 'check', 'lift', 'drop', 'look', 'hustle', 'back', 'change', 'pull']) i[n] = this.any(k[n]);
      let rx = 0, ry = 0; const p = o.pad === undefined ? null : this.pads[o.pad];
      if (p) { const dz = v => (Math.abs(v || 0) < 0.18 ? 0 : v); const ax = dz(p.axes[0]), ay = -dz(p.axes[1]); if (ax || ay) { x = ax; y = ay; } rx = dz(p.axes[2]); ry = -dz(p.axes[3]); for (const n in PAD) for (const b of PAD[n]) if (p.buttons[b] && (p.buttons[b].pressed || p.buttons[b].value > 0.4)) i[n] = true; }
      const a = o.heading, sn = Math.sin(a), cs = Math.cos(a); i.x = sn * y - cs * x; i.z = cs * y + sn * x; i.aim = null; i.net = null; i.moved = false;
      if ((rx || ry) && u.p) { i.aim = { x: u.p.x + (sn * ry - cs * rx) * 9, z: u.p.z + (cs * ry + sn * rx) * 9 }; i.moved = true; } else if (o.mouse && this.device === 'mouse' && this.mouse.on && o.view) this.point(i, o.view, u);
    }
    /** The pointer on the ice, or on the goal mouth when it covers it. */
    point(i, view, u) {
      const { o, d } = view.ray(this.mouse.x, this.mouse.y); i.moved = this.mouse.moved;
      const dir = u.dir || 1, gx = dir * K.GOAL; let t = Math.abs(d[0]) > 1e-4 ? (gx - o[0]) / d[0] : -1;
      if (t > 0) { const y = o[1] + d[1] * t, z = o[2] + d[2] * t; if (Math.abs(z) < K.POST + 0.32 && y > -0.12 && y < K.BAR + 0.35) i.net = { z: M.clamp(z, -1.12, 1.12), y: M.clamp(y, 0.03, 1.42) }; }
      if (d[1] < -0.002) { t = -o[1] / d[1]; const x = o[0] + d[0] * t, z = o[2] + d[2] * t, l = Math.hypot(x, z); i.aim = { x: M.clamp(x, -40, 40), z: M.clamp(z, -30, 30) }; } else i.aim = { x: o[0] + d[0] * 40, z: o[2] + d[2] * 40 };
    }
    get pointer() { const c = this.canvas; return this.device === 'mouse' && this.mouse.on ? [M.clamp(this.mouse.x / (c.clientWidth || 1) * 2 - 1, -1, 1), M.clamp(1 - this.mouse.y / (c.clientHeight || 1) * 2, -1, 1) * -1] : [0, 0]; }
  };
})(globalThis.FSH);
