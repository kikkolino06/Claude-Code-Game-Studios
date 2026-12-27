// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// Words and figures over the picture: the score, the man you play, what was called, who scored,
// short advice the first time something matters, and the menus.
(function (F) {
  const { M } = F, L = F.Look, $ = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h !== undefined) e.innerHTML = h; return e; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); F.esc = esc;
  const PER = ['', '1ST', '2ND', '3RD', 'OT', 'SO'];
  const crests = new Map();
  /** A club's crest as a picture for the page. */
  F.crestURL = (T, kit, px = 128) => { const own = T.crest.startsWith('own:') ? F.custom.logo(T.crest.slice(4)) : null, key = [T.crest, own && own.src0, kit.base, kit.trim, kit.line, px].join(); if (!crests.has(key)) { const c = L.canvas(px, px); L.crest(c.getContext('2d'), T.crest, kit, px / 2, px / 2, px * 0.47); crests.set(key, c.toDataURL()); } return crests.get(key); };
  const strong = k => (L.lum(k.base) > 0.55 ? k.trim : k.base); F.strong = strong;

  F.Hud = class {
    constructor(root) {
      this.root = root; this.el = {}; const add = (n, c, h) => { const e = $('div', c, h); this.el[n] = e; root.appendChild(e); return e; };
      add('bug', 'bug'); add('me0', 'me left'); add('me1', 'me right'); add('low', 'low'); add('feed', 'feed'); add('tip', 'tip'); add('tag', 'tag', '<b>REPLAY</b><span></span>'); add('hold', 'hold'); add('fade', 'fade'); this.last = {}; this.toasts = []; this.lowT = 0; this.seen = {}; this.tipT = 0;
      try { this.seen = JSON.parse(localStorage.getItem('fsh-learned') || '{}'); } catch (e) { this.seen = {}; }
    }
    set(name, html, on = true) { const e = this.el[name]; if (this.last[name] !== html) { this.last[name] = html; e.innerHTML = html; } if (e.classList.contains('on') !== on) e.classList.toggle('on', on); }
    show(on) { this.root.classList.toggle('on', on); }
    clear() { this.toasts = []; this.lowT = 0; this.el.feed.innerHTML = ''; for (const n of ['low', 'tip', 'tag', 'hold']) this.el[n].classList.remove('on'); }
    /** A line of news from the match. */
    news(n, W) {
      const T = n.team === 0 || n.team === 1 ? F.TEAMS[W.club[n.team]] : null, kit = T && (n.team ? T.away : T.home), col = kit ? strong(kit) : '#1b2836', who = n.who && n.who.info ? `${n.who.info.num} ${esc(F.shortName(n.who.info))}` : '';
      if (n.kind === 'goal') this.lower(T, kit, `GOAL`, who || esc(n.text), n.as && n.as.length ? 'Assists: ' + n.as.map(a => esc(F.shortName(a.info))).join(', ') : n.how === 'shootout' || n.how === 'penalty shot' ? esc(n.how) : 'Unassisted' + (n.how && n.how !== 'even' ? ' · ' + esc(n.how) : ''), 6);
      else if (n.kind === 'penalty') this.lower(T, kit, `${n.min === 10 ? '10:00' : n.min + ':00'}`, esc(n.text), who || (n.bench ? 'Bench penalty' : T ? esc(T.name) : ''), 4.4);
      else if (n.kind === 'injury') this.lower(T, kit, 'HURT', who, esc(n.text), 4.6);
      else if (n.kind === 'call') this.lower(T, kit, esc(n.text).toUpperCase(), '', '', 2.6);
      else if (n.kind === 'save') this.toast(`<b style="--c:${col}">${esc(n.text)}</b><span>${who}</span>`, n.big);
      else if (n.kind === 'head') this.toast(`<b style="--c:#b3261e">${esc(n.text)}</b>${who ? `<span>${who}</span>` : ''}`, true);
      else if (n.kind === 'small') this.toast(`<b style="--c:${col}">${esc(n.text)}</b><span>${who || (T ? esc(T.name) : '')}</span>`);
      else if (n.kind === 'tip') this.advice(esc(n.text), 2.6);
      else if (n.kind === 'wait') this.wait = { text: n.text, team: n.team, t: 0 };
    }
    lower(T, kit, big, a, b, secs) { this.lowT = secs; this.set('low', `${T ? `<img src="${F.crestURL(T, kit)}" alt="">` : ''}<div class="lb" style="--c:${kit ? strong(kit) : '#1b2836'};--d:${kit ? kit.trim : '#fff'}"><b class="${big.length > 9 ? 'long' : ''}">${big}</b>${a || b ? `<div><em>${a}</em><span>${b}</span></div>` : ''}</div>`); }
    toast(html, strongOne) { const e = $('div', 'toast' + (strongOne ? ' big' : ''), html); this.el.feed.appendChild(e); this.toasts.push({ e, t: strongOne ? 3.4 : 2.3 }); while (this.toasts.length > 3) this.toasts.shift().e.remove(); }
    advice(html, secs) { this.tipT = secs; this.tipId = ''; this.set('tip', html); }
    /** Teach something once or twice, when it first matters. */
    teach(id, html, max = 2) { const s = this.seen; if ((s[id] || 0) >= max || this.tipT > 0) return false; s[id] = (s[id] || 0) + 1; this.advice(html, 5.2); this.tipId = id; try { localStorage.setItem('fsh-learned', JSON.stringify(s)); } catch (e) { /* not kept */ } return true; }
    update(W, dt, o) {
      const R = W.rules, [h, a] = W.club.map(c => F.TEAMS[c]), row = (T, k, t) => `<div class="tm" style="--c:${strong(k)};--d:${L.lum(k.base) > 0.55 ? k.base : k.trim}"><img src="${F.crestURL(T, k)}" alt=""><b>${T.id}</b><i>${R.score[t]}</i></div>`;
      let strip = ''; const adv = R.shootout ? 0 : R.strength(0) - R.strength(1);
      if (R.shootout) { const s = R.shootout, d = l => (l || []).map(g => `<u class="${g ? 'y' : 'n'}"></u>`).join(''); strip = `<div class="pp" style="--c:#1b2836">${h.id} ${d(s.shots ? s.shots[0] : [])} &nbsp; ${a.id} ${d(s.shots ? s.shots[1] : [])}</div>`; } else if (adv) { const t = adv > 0 ? 0 : 1, box = R.short(1 - t), left = box.length ? Math.min(...box.map(q => q.left)) : 0, T = t ? a : h, k = t ? a.away : h.home; strip = `<div class="pp" style="--c:${strong(k)}">${T.id} ${R.strength(t)} ON ${R.strength(1 - t)} <s>${F.clockText(left)}</s></div>`; } else if (R.strength(0) < 5 && !R.isOvertime) strip = `<div class="pp" style="--c:#1b2836">${R.strength(0)} ON ${R.strength(1)}</div>`;
      const pend = R.pending && R.pending.length && W.phase === 'play' ? `<div class="pp warn">DELAYED PENALTY ${F.TEAMS[W.club[R.pending[0].team]].id}</div>` : R.offside ? `<div class="pp warn">OFFSIDE IF TOUCHED</div>` : ''; const ext = !W.shootLive && !R.shootout ? [0, 1].filter(t => !W.goalies[t]).map(t => `<div class="pp warn">${F.TEAMS[W.club[t]].id} NET EMPTY</div>`).join('') : '';
      this.set('bug', `<div class="main">${row(h, h.home, 0)}${row(a, a.away, 1)}<div class="ck"><b>${R.shootout ? 'Shootout' : F.clockText(R.clock)}</b>${R.shootout ? '' : `<span>${PER[Math.min(4, R.period)] || 'OT'}</span>`}</div></div><div class="sub"><span>SHOTS ${W.stats[0].shots} - ${W.stats[1].shots}</span>${strip}${pend}${ext}</div>`);
      for (let i = 0; i < 2; i++) { const u = W.users[i], p = u && !u.auto && u.p; if (!p || !p.info || !o.play) { this.el['me' + i].classList.remove('on'); continue; } const has = W.puck.owner === p, st = has && p.head.down ? 'HEAD DOWN' : has && p.head.up ? 'HEAD UP' : p.hurt ? 'HURT' : has ? 'ON THE PUCK' : ''; this.set('me' + i, `<b>${p.info.num}</b><div><em>${esc(F.shortName(p.info))}</em><span class="${st === 'HEAD DOWN' || st === 'HURT' ? 'bad' : ''}">${st || { C: 'CENTRE', LW: 'LEFT WING', RW: 'RIGHT WING', LD: 'LEFT DEFENCE', RD: 'RIGHT DEFENCE' }[p.info.pos]}</span><div class="legs"><i style="width:${Math.round(p.legs * 100)}%"></i></div></div>`); }
      if (this.lowT > 0) { this.lowT -= dt; if (this.lowT <= 0) this.el.low.classList.remove('on'); } if (this.tipId === 'draw' && W.phase === 'play') this.tipT = Math.min(this.tipT, 0.01); if (this.tipT > 0) { this.tipT -= dt; if (this.tipT <= 0) this.el.tip.classList.remove('on'); }
      for (const t of this.toasts.slice()) { t.t -= dt; if (t.t < 0.3) t.e.classList.add('out'); if (t.t <= 0) { t.e.remove(); this.toasts.splice(this.toasts.indexOf(t), 1); } }
    }
    replay(on, text) { this.el.tag.classList.toggle('on', on); if (on) { this.lowT = 0; this.el.low.classList.remove('on'); } if (on) this.el.tag.lastChild.textContent = text; }
    /** Numbers of the match, side by side. */
    table(W) { const s = W.stats, R = W.rules, f = (n, a, b) => { const m = Math.max(1, a + b), w = Math.round(a / m * 100); return `<tr><td>${a}</td><th>${n}<div class="bar"><i style="width:${w}%"></i></div></th><td>${b}</td></tr>`; }, pct = i => (s[i].passes ? Math.round(100 * s[i].passOk / s[i].passes) : 0), T = Math.max(1, s[0].attack + s[1].attack); return `<table class="nums">${f('Shots', s[0].shots, s[1].shots)}${f('Hits', s[0].hits, s[1].hits)}${f('Face-offs won', s[0].fow, s[1].fow)}${f('Blocked shots', s[0].blocks, s[1].blocks)}${f('Passes completed %', pct(0), pct(1))}${f('Attack time %', Math.round(100 * s[0].attack / T), Math.round(100 * s[1].attack / T))}${f('Penalty minutes', s[0].pim, s[1].pim)}${f('Power-play goals', s[0].ppg, s[1].ppg)}${f('Passes to a man he looked at', s[0].looks, s[1].looks)}${f('Blind-side hits', s[0].blind, s[1].blind)}</table>`; }
    score(W) { const [h, a] = W.club.map(c => F.TEAMS[c]), R = W.rules, s = (T, k, t) => `<div class="side" style="--c:${strong(k)}"><img src="${F.crestURL(T, k, 256)}" alt=""><em>${esc(T.city)}</em><b>${esc(T.name)}</b></div>`; return `<div class="final">${s(h, h.home, 0)}<div class="res">${R.score[0]}<i>-</i>${R.score[1]}</div>${s(a, a.away, 1)}</div>`; }
  };

  /** Screens of buttons, for mouse, keys and gamepad alike. A screen is html with data-act on what can be chosen. */
  F.Menu = class {
    constructor(root, act) {
      this.root = root; this.act = act; this.i = 0; this.name = null;
      root.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) { b.blur(); this.fire(b, 0); } }); root.addEventListener('mousemove', e => { const b = e.target.closest('[data-act]'); if (b) this.focus(this.list().indexOf(b)); });
      root.addEventListener('input', e => { if (e.target.dataset.set) act('set:' + e.target.dataset.set, e.target.type === 'checkbox' ? e.target.checked : e.target.value, e.target); }); root.addEventListener('change', e => { if (e.target.type === 'file') act('file:' + e.target.dataset.file, e.target.files[0], e.target); });
    }
    list() { return Array.from(this.root.querySelectorAll('[data-act]')).filter(b => !b.disabled && b.offsetParent !== null); }
    open(name, html, keep) { const same = this.name === name, sc = same && this.root.querySelector('.scroll') ? this.root.querySelector('.scroll').scrollTop : 0; this.name = name; this.root.innerHTML = html; this.root.className = 'menu on ' + name; if (!same && !keep) this.i = Math.max(0, this.list().findIndex(b => b.dataset.first !== undefined)); this.focus(this.i); if (sc) this.root.querySelector('.scroll').scrollTop = sc; }
    close() { this.name = null; this.root.className = 'menu'; this.root.innerHTML = ''; }
    focus(i) { const l = this.list(); if (!l.length) return; this.i = M.clamp(i, 0, l.length - 1); l.forEach((b, k) => b.classList.toggle('at', k === this.i)); }
    fire(b, d) { if (b) this.act(b.dataset.act, d, b); }
    /** Arrow keys move, left and right change a value, Enter chooses. */
    key(code) {
      const l = this.list(), b = l[this.i]; if (!l.length) return false; const go = (dx, dy) => { const r = b.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let best = -1, bv = 1e9; l.forEach((q, k) => { if (q === b) return; const s = q.getBoundingClientRect(), x = s.left + s.width / 2 - cx, y = s.top + s.height / 2 - cy, f = x * dx + y * dy, o = Math.abs(x * dy) + Math.abs(y * dx); if (f > 4 && f + o * 2.2 < bv) { bv = f + o * 2.2; best = k; } }); if (best >= 0) { this.focus(best); l[best].scrollIntoView({ block: 'nearest' }); } };
      if (code === 'ArrowDown' || code === 'KeyS') go(0, 1); else if (code === 'ArrowUp' || code === 'KeyW') go(0, -1); else if (code === 'ArrowRight' || code === 'KeyD') { if (b && b.dataset.pick !== undefined) this.fire(b, 1); else go(1, 0); } else if (code === 'ArrowLeft' || code === 'KeyA') { if (b && b.dataset.pick !== undefined) this.fire(b, -1); else go(-1, 0); } else if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') this.fire(b, b && b.dataset.pick !== undefined ? 1 : 0); else return false; return true;
    }
  };
})(globalThis.FSH);
