// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does stopping a puck through the mask feel tense and fair?
// Date: 2026-12-29
//
// The simulation: the goalie you move, the skaters who shoot, the puck and what it hits,
// the score, and the demo goalie. It runs only on the fixed step and reads every number
// from config.js (tune) and every random draw from rng().
//
// Two spaces. World: the goal line is z = 0, +z goes up ice. Goalie ("local"): the pose
// space of pose.js, where the catching hand is +x. A right-catching goalie is mirrored.
(function () {
  'use strict';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const G = 9.81, MPH = 0.44704, PUCK_R = 0.038, PUCK_H = 0.0127;
  const NET = { halfW: 0.9144, height: 1.2192, post: 0.030 };

  const ZONES = [
    { name: 'glove side, top shelf', x: 0.74, y: 1.06, hard: 1 },
    { name: 'blocker side, top shelf', x: -0.74, y: 1.06, hard: 1 },
    { name: 'glove side, along the ice', x: 0.76, y: 0.07, hard: 0.7 },
    { name: 'blocker side, along the ice', x: -0.76, y: 0.07, hard: 0.7 },
    { name: 'glove side', x: 0.68, y: 0.66, hard: 0.35 },
    { name: 'blocker side', x: -0.68, y: 0.62, hard: 0.35 },
    { name: 'five hole', x: 0.02, y: 0.06, hard: 0.55 },
    { name: 'into the chest', x: 0.12, y: 0.66, hard: 0.0 },
  ];
  const SPOTS = {
    'left circle': [4.9, 6.3], 'right circle': [-4.9, 6.3], slot: [0.9, 7.2], 'high slot': [-0.7, 9.6],
    point: [4.4, 14.6], 'in close': [1.7, 3.9],
  };
  const TYPE_NAMES = { wrist: 'wrist shot', snap: 'snap shot', slap: 'slap shot', backhand: 'backhand', deke: 'breakaway', onetimer: 'one-timer', rebound: 'rebound' };

  function create(settings, hooks) {
    const S = {
      settings, t: 0, phase: 'ready', phaseT: 0.8, attempts: 0, saves: 0, goals: 0, faced: 0, misses: 0,
      streak: 0, bestStreak: 0, period: 1, score: 0, gained: '', done: false,
      byZone: {}, byPart: {}, fastestSave: 0, log: [],
      total: settings.mode === 'match' ? settings.shots : settings.mode === 'shootout' ? 5 : Infinity,
      mirror: settings.hand === 'right' ? -1 : 1,
      msg: { title: '', sub: '', good: true, t: 0 },
      goalie: { x: 0, z: 0.95, yaw: 0, vx: 0, vz: 0, b: 0, pd: 0, poke: 0, pokeT: 0, pokeCd: 0, wasDown: false, slideArmed: true,
        glove: V(0.50, 1.07, 0.52), block: V(-0.45, 1.00, 0.52), gloveVel: V(0, 0, 0), blockVel: V(0, 0, 0), pose: null },
      puck: { p: V(0, PUCK_H, 8), v: V(0, 0, 0), live: false, held: true, visible: true, inNet: false },
      shooter: skater(), crasher: skater(), shot: null, plan: null, demo: { react: 0, errX: 0, errY: 0, poked: false },
    };
    const api = { S, step: dt => step(S, dt, hooks), autoInput: () => autoInput(S), release: () => release(S, hooks) };
    newShot(S, hooks);
    posePlayers(S, 0);
    return api;
  }

  function skater() { return { visible: false, x: 0, z: 10, yaw: Math.PI, hand: 1, stride: 0, glide: 0, windup: 0, follow: 0, slap: 0, puck: V(-0.45, PUCK_H, 0.75), pose: null }; }

  // ---------------------------------------------------------------- planning a shot
  function progress(S) {
    const m = S.settings.mode;
    if (m === 'match') return clamp(S.attempts / Math.max(1, S.total - 1), 0, 1);
    if (m === 'endless') return clamp(S.attempts / 36, 0, 1);
    if (m === 'shootout') return 0.7;
    return 0.45;
  }
  // the first four shots of a match teach by doing, at a fraction of real speed
  const WARMUP = [
    { type: 'wrist', spot: 'slot', x: 0.6, z: 7.6, zone: 'glove side', frac: 0.40, coach: 'Glove side: move the mouse across and catch it. Watch their head: it shows where.' },
    { type: 'wrist', spot: 'slot', x: -0.6, z: 7.6, zone: 'blocker side', frac: 0.42, coach: 'Blocker side: meet it with the board.' },
    { type: 'snap', spot: 'slot', x: 0.3, z: 7.0, zone: 'five hole', frac: 0.45, coach: 'Low one coming: hold Space to drop into the butterfly.' },
    { type: 'wrist', spot: 'right circle', x: -3.4, z: 6.0, zone: 'glove side', frac: 0.52, path: [[3.6, 7.2], [-3.4, 6.0]], coach: 'They skate across: A or D keeps you square.' },
  ];
  const pick = list => { let r = rng() * list.reduce((a, b) => a + b[1], 0); for (const [v, w] of list) { r -= w; if (r <= 0) return v; } return list[0][0]; };

  function planShot(S) {
    const mode = S.settings.mode, p = progress(S), drill = S.settings.drill || {};
    if (mode === 'match' && S.attempts < WARMUP.length) return Object.assign({ hand: 1, p, warm: true }, WARMUP[S.attempts]);
    let type;
    if (mode === 'shootout') type = 'deke';
    else if (mode === 'training' && drill.type && drill.type !== 'any') type = drill.type;
    else if (p < 0.3) type = pick([['wrist', 75], ['snap', 25]]);
    else if (p < 0.65) type = pick([['wrist', 40], ['snap', 28], ['slap', 20], ['backhand', 8], ['onetimer', 8]]);
    else type = pick([['wrist', 28], ['snap', 22], ['slap', 16], ['backhand', 10], ['onetimer', 13], ['deke', 14]]);
    let spot;
    if (mode === 'training' && drill.spot && drill.spot !== 'any') spot = drill.spot;
    else if (type === 'slap') spot = pick([['point', 3], ['left circle', 2], ['right circle', 2], ['high slot', 2]]);
    else if (type === 'backhand') spot = pick([['in close', 3], ['slot', 2]]);
    else if (p < 0.3) spot = pick([['slot', 3], ['high slot', 3], ['left circle', 2], ['right circle', 2]]);
    else spot = pick([['slot', 3], ['high slot', 2], ['left circle', 3], ['right circle', 3], ['in close', 1]]);
    let [sx, sz] = SPOTS[spot];
    if (spot === 'point' || spot === 'slot' || spot === 'high slot' || spot === 'in close') sx *= rng() < 0.5 ? -1 : 1;
    sx += (rng() - 0.5) * 0.9; sz += (rng() - 0.5) * 0.9;
    const hand = rng() < 0.62 ? 1 : -1;
    return { type, spot, x: sx, z: sz, hand, p };
  }

  function newShot(S, hooks) {
    const plan = S.plan = planShot(S);
    const sh = S.shooter;
    Object.assign(sh, skater(), { visible: true, hand: plan.hand });
    S.crasher.visible = false;
    if (plan.type === 'deke') {
      const s = rng() < 0.5 ? 1 : -1;
      plan.path = [[0, 17], [s * 0.8, 10], [s * 1.7, 6.0], [-s * 1.1 * (rng() < 0.25 ? -1 : 1), 3.3]];
    }
    if (plan.path) {
      plan.x = plan.path[0][0]; plan.z = plan.path[0][1];
      sh.x = plan.x; sh.z = plan.z; plan.seg = 1;
    } else {
      sh.x = plan.x + Math.sign(plan.x || 1) * 1.3; sh.z = plan.z + (plan.type === 'onetimer' ? 0.8 : 3.6);
      if (plan.type === 'onetimer') {
        const other = S.crasher;
        Object.assign(other, skater(), { visible: true, hand: -plan.hand, x: -Math.sign(plan.x || 1) * 5.0, z: 5.5 + rng() * 2 });
        faceTo(other, sh.x, sh.z);
      }
    }
    faceTo(sh, 0, 0);
    S.phase = 'ready'; S.phaseT = plan.warm ? 1.2 : plan.type === 'deke' ? 0.9 : 0.55;
    S.coach = plan.coach || '';
    S.puck.live = false; S.puck.held = true; S.puck.inNet = false; S.puck.visible = true;
    S.shot = null; S.demo.poked = false;
    carry(S, plan.type === 'onetimer' ? S.crasher : sh);
    hooks.target(null);
  }

  const faceTo = (sk, x, z) => { sk.yaw = Math.atan2(x - sk.x, z - sk.z); };
  function skaterMatrix(sk) {
    const m = new THREE.Matrix4().makeRotationY(sk.yaw).setPosition(sk.x, 0, sk.z);
    if (sk.hand < 0) m.multiply(new THREE.Matrix4().makeScale(-1, 1, 1));
    return m;
  }
  function carry(S, sk) {
    S.puck.p.copy(sk.puck).applyMatrix4(skaterMatrix(sk));
    S.puck.v.set(0, 0, 0);
  }

  // ---------------------------------------------------------------- the goalie
  function goalieMatrix(S) {
    const g = S.goalie;
    const m = new THREE.Matrix4().makeRotationY(g.yaw).setPosition(g.x, 0, g.z);
    if (S.mirror < 0) m.multiply(new THREE.Matrix4().makeScale(-1, 1, 1));
    return m;
  }

  function moveToward(cur, target, speed, dt, vel) {
    const d = target.clone().sub(cur), len = d.length(), step = speed * dt;
    if (len > step) d.multiplyScalar(step / len);
    vel.copy(d).divideScalar(dt);
    cur.add(d);
  }

  function updateGoalie(S, dt, input, hooks) {
    const g = S.goalie;
    // the dive: launch, lay out, land, get up
    g.diveCd = (g.diveCd || 0) - dt;
    if (input.dive && !g.diving && g.diveCd <= 0) {
      g.diving = true; g.diveT = 0; g.landed = false; g.diveDir = input.dive;
      g.diveReach = Math.max(Math.abs(g.x), 0.45); // you end up at the post, not past it
      g.diveH = input.aim ? clamp(input.aim.y, 0.1, 1.3) : 0.45;
      g.diveX = input.aim ? Math.abs(input.aim.x) : 1.05;
      hooks.sound('scrape', 1.5);
    }
    if (g.diving) {
      g.diveT += dt;
      if (g.diveT < 0.14 && input.aim) { g.diveH = clamp(input.aim.y, 0.1, 1.3); g.diveX = Math.abs(input.aim.x); }
      g.dive = g.diveT < 0.20 ? smooth(0, 0.20, g.diveT) : 1 - smooth(0.72, tune.diveTime, g.diveT);
      if (!g.landed && g.diveT > 0.22) { g.landed = true; hooks.sound('body'); diveMarks(S, hooks); }
      if (g.diveT >= tune.diveTime) { g.diving = false; g.dive = 0; g.diveCd = 0.12; }
    }
    const down = input.down && !g.diving;
    if (down && !g.wasDown) { hooks.sound('scrape', 0.9); butterflyMarks(S, hooks); }
    g.wasDown = down;
    g.b = clamp(g.b + (down ? dt / tune.butterflyDown : -dt / tune.butterflyUp), 0, 1);
    g.pd = clamp(g.pd + (input.paddle ? dt / 0.12 : -dt / 0.18), 0, 1);
    g.pokeCd -= dt;
    if (input.poke && g.pokeCd <= 0) { g.pokeT = 0.36; g.pokeCd = 0.85; hooks.sound('scrape', 0.6); }
    g.pokeT = Math.max(0, g.pokeT - dt);
    g.poke = g.pokeT > 0 ? Math.sin(Math.PI * (1 - g.pokeT / 0.36)) : 0;

    const px = g.x, pz = g.z;
    if (g.diving) {
      g.vx = g.diveT < 0.20 ? g.diveDir * tune.diveSpeed : g.vx * Math.exp(-7 * dt);
      g.vz *= Math.exp(-7 * dt);
    } else if (g.b < 0.5) {
      const sp = input.sprint ? tune.tpushSpeed : tune.shuffleSpeed, acc = input.sprint ? 16 : 12;
      const tx = input.mx * sp, tz = input.mz * sp * 0.8;
      g.vx += clamp(tx - g.vx, -acc * dt, acc * dt);
      g.vz += clamp(tz - g.vz, -acc * dt, acc * dt);
      g.slideArmed = true;
    } else {
      // butterfly slide: one push, then you glide
      if (!input.mx && !input.mz) g.slideArmed = true;
      else if (g.slideArmed) { g.vx = input.mx * tune.slideSpeed; g.vz = input.mz * tune.slideSpeed * 0.4; g.slideArmed = false; hooks.sound('scrape', 1.2); }
      g.vx *= Math.exp(-2.4 * dt); g.vz *= Math.exp(-3.5 * dt);
    }
    g.x = clamp(g.x + g.vx * dt, g.diving ? -g.diveReach : -1.2, g.diving ? g.diveReach : 1.2);
    g.z = clamp(g.z + g.vz * dt, 0.22, 1.95);
    if (g.z < 0.45 && !g.diving) g.x = clamp(g.x, -0.72, 0.72); // the posts
    if (Math.hypot(g.x - px, g.z - pz) / dt > 0.7) {
      const c = Math.cos(g.yaw), s = Math.sin(g.yaw);
      for (const side of [-0.34, 0.34]) hooks.scratch(px + side * c, pz - side * s, g.x + side * c, g.z - side * s, 0.34);
    }
    // stay square to the puck
    const seen = S.puck.visible && !S.puck.inNet && S.puck.p.z > -0.2 ? S.puck.p : V(0, 0, 9);
    const caught = S.puck.held && !!S.caughtAt; // a puck in your own glove is nothing to turn to
    const want = caught || g.diving ? g.yaw : clamp(Math.atan2(seen.x - g.x, Math.max(seen.z - g.z, 0.7)) * 0.8, -1.0, 1.0);
    g.yaw += clamp(want - g.yaw, -4.5 * dt, 4.5 * dt);

    // hands: the hand on the side you point at goes there, the other stays ready
    const b = g.b;
    const restG = V(0.50, lerp(1.07, 0.84, b), 0.52), restB = V(-0.45, lerp(1.00, 0.74, b), 0.52);
    let gT = restG, bT = restB, lean = 0, crouch = 0, flip = 0, ext = 0;
    if (input.aim) {
      const { x, y } = input.aim;
      const gw = smooth(-0.34, 0.08, x), bw = smooth(-0.34, 0.08, -x);
      // above the waist the glove catches fingers up; below it, fingers down
      flip = smooth(1.05, 0.78, y) * gw;
      const reachZ = lerp(0.40, 0.56, smooth(0.45, 1.05, y));
      const up = V(x - 0.06, Math.max(y - 0.20, 0.13), reachZ), downward = V(x - 0.12, Math.max(y + 0.14, 0.20), reachZ);
      gT = up.lerp(downward, smooth(1.05, 0.78, y));
      gT.x = Math.max(gT.x, -0.12);
      gT = restG.clone().lerp(gT, gw);
      bT = restB.clone().lerp(V(Math.min(x, 0.12), Math.max(y - 0.04, 0.16), reachZ - 0.04), bw);
      crouch = smooth(1.05, 0.45, y) * smooth(0.12, 0.55, Math.abs(x));
      lean = clamp(x, -1, 1) * smooth(0.30, 0.85, Math.abs(x));
      if (y < 0.45) ext = smooth(0.45, 0.75, Math.abs(x)) * Math.sign(x);
    }
    // caught: flash the leather, puck and all, up where you can see it
    g.catchT = S.puck.held && S.caughtAt ? (g.catchT || 0) + dt : 0;
    if (g.catchT > 0.06) { gT = V(0.28, lerp(1.20, 1.00, b), 0.52); flip = 0; crouch = 0; lean = 0; }
    const ease = (name, want, rate) => { g[name] = (g[name] || 0) + clamp(want - (g[name] || 0), -rate * dt, rate * dt); };
    ease('crouch', crouch, 7); ease('flip', flip, 10); ease('ext', ext * g.b, 8); ease('show', g.catchT > 0.06 ? 1 : 0, 7);
    // the glove snaps shut on a catch, then opens a little to show the puck
    const shut = g.catchT > 0 ? (g.catchT < 0.85 ? 1 : 0.30) : 0;
    ease('close', shut, shut > (g.close || 0) ? 16 : 3);
    moveToward(g.glove, gT, tune.gloveSpeed, dt, g.gloveVel);
    moveToward(g.block, bT, tune.blockerSpeed, dt, g.blockVel);
    g.leanNow = (g.leanNow || 0) + clamp(lean - (g.leanNow || 0), -7 * dt, 7 * dt);

    const inv = goalieMatrix(S).invert();
    const look = seen.clone().applyMatrix4(inv);
    const vxLocal = (g.vx * Math.cos(g.yaw) - g.vz * Math.sin(g.yaw)) * S.mirror;
    g.pose = BluePose.goalie({ b: g.b, pd: g.pd, poke: g.poke, glove: g.glove, block: g.block, look, leanX: g.leanNow, crouch: g.crouch, flip: g.flip, ext: g.ext, show: g.show, close: g.close, dive: g.dive, diveSide: (g.diveDir || 1) * S.mirror, diveH: g.diveH, diveX: g.diveX, push: clamp(-vxLocal / 2, -1, 1) }, window.MODEL_BODY);
  }

  function diveMarks(S, hooks) {
    const g = S.goalie;
    for (let i = 0; i < 9; i++) {
      const z = g.z - 0.14 + i * 0.035;
      hooks.scratch(g.x - g.diveDir * (0.9 - i * 0.03), z, g.x + g.diveDir * (0.3 + i * 0.05), z + 0.04, 0.5);
    }
  }

  function butterflyMarks(S, hooks) {
    const g = S.goalie, c = Math.cos(g.yaw), s = Math.sin(g.yaw);
    const w = (lx, lz) => [g.x + lx * c + lz * s, g.z - lx * s + lz * c];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const a = w(side * (0.18 + i * 0.09), 0.14 + i * 0.012), b = w(side * (0.27 + i * 0.09), 0.14 + (i + 1) * 0.012 - 0.03);
        hooks.scratch(a[0], a[1], b[0], b[1], 0.55);
      }
    }
  }

  // ---------------------------------------------------------------- shooters
  function updateSkater(sk, dt, look) {
    const want = look || { yaw: 0, pitch: 0 };
    sk.lookYaw = (sk.lookYaw || 0) + (want.yaw - (sk.lookYaw || 0)) * Math.min(1, dt * 9);
    sk.lookPitch = (sk.lookPitch || 0) + (want.pitch - (sk.lookPitch || 0)) * Math.min(1, dt * 9);
    sk.pose = BluePose.shooter({ stride: sk.stride, glide: sk.glide, windup: sk.windup, follow: sk.follow, slap: sk.slap, puck: sk.blade || sk.puck, lookYaw: sk.lookYaw, lookPitch: sk.lookPitch }, window.MODEL_BODY);
  }
  function posePlayers(S, dt) {
    if (!S.goalie.pose) updateGoalie(S, 1 / 60, { mx: 0, mz: 0, down: false, aim: null }, { sound() {}, scratch() {} });
    for (const sk of [S.shooter, S.crasher]) if (sk.visible) updateSkater(sk, dt);
  }

  function skateToward(sk, x, z, speed, dt) {
    const dx = x - sk.x, dz = z - sk.z, d = Math.hypot(dx, dz), step = speed * dt;
    if (d <= step) { sk.x = x; sk.z = z; return true; }
    sk.x += dx / d * step; sk.z += dz / d * step;
    sk.stride += dt * 7.5;
    sk.glide = Math.min(1, sk.glide + dt * 5);
    return false;
  }

  function windupTime(S, type) {
    const k = { rookie: 1.18, pro: 1.0, nhl: 0.86 }[S.settings.speed];
    const key = type === 'deke' ? 'snapWindup' : type === 'onetimer' ? 'snapWindup' : type + 'Windup';
    return tune[key] * k * lerp(1.12, 0.9, S.plan.p) * (S.plan.warm ? 1.7 : 1);
  }

  function beginWindup(S, hooks) {
    const sh = S.shooter, type = S.plan.type;
    S.phase = 'windup'; S.windupLength = S.phaseT = windupTime(S, type);
    faceTo(sh, 0, 0);
    const plan = S.plan, from = sh.puck.clone().applyMatrix4(skaterMatrix(sh));
    plan.aimZone = plan.warm ? ZONES.find(z => z.name === plan.zone) : chooseTarget(S, from, S.settings.mode === 'training');
    // late in a game a good shooter sometimes looks one way and shoots the other
    const shown = !plan.warm && plan.p > 0.6 && rng() < 0.22 ? ZONES[(rng() * ZONES.length) | 0] : plan.aimZone;
    const t = V(shown.x * S.mirror, shown.y, 0).applyMatrix4(skaterMatrix(sh).invert());
    plan.look = { yaw: clamp(Math.atan2(t.x, t.z) * 6, -0.95, 0.95), pitch: shown.y > 0.9 ? -0.34 : shown.y < 0.3 ? 0.42 : 0.04 };
  }

  function animateWindup(S, k) {
    const sh = S.shooter, type = S.plan.type;
    sh.glide = Math.max(0, sh.glide - 0.08);
    sh.windup = smooth(0, 0.8, k);
    sh.slap = type === 'slap' || type === 'onetimer' ? 1 : 0;
    const whip = smooth(0.78, 1, k);
    if (type === 'backhand') sh.puck.set(lerp(-0.45, 0.72, smooth(0, 0.45, k)) - whip * 0.3, PUCK_H, 0.6 - sh.windup * 0.3 + whip * 0.45);
    else if (sh.slap) sh.puck.set(-0.66, PUCK_H, 0.45);
    else if (type === 'wrist') sh.puck.set(lerp(-0.45, -0.82, sh.windup) + whip * 0.3, PUCK_H, lerp(0.75, -0.02, sh.windup) + whip * 0.8);
    else sh.puck.set(lerp(-0.45, -0.66, sh.windup) + whip * 0.16, PUCK_H, lerp(0.75, 0.28, sh.windup) + whip * 0.55);
    if (sh.slap) {
      const back = smooth(0, 0.65, k) * (1 - smooth(0.8, 1, k));
      sh.blade = sh.puck.clone().add(V(-0.20 * back, 1.20 * back, -1.05 * back));
    } else sh.blade = sh.puck;
  }

  function chooseTarget(S, from, isTraining) {
    const g = S.goalie, p = S.plan.p, drill = S.settings.drill || {};
    let list = ZONES;
    if (isTraining && drill.height && drill.height !== 'any') {
      list = ZONES.filter(z => drill.height === 'high' ? z.y > 0.9 : drill.height === 'low' ? z.y < 0.2 : z.y >= 0.2 && z.y <= 0.9);
    }
    const weighted = list.map(z => [z, Math.max(0.12, 1.0 - Math.abs(z.hard - (0.15 + 0.8 * p)) * 1.25)]);
    let choice = pick(weighted);
    // a good shooter looks for what you are not covering
    if (rng() < 0.15 + 0.5 * p) {
      const inv = goalieMatrix(S).invert();
      const covered = z => {
        const t = V(z.x * S.mirror, z.y, -0.1);
        const k = clamp((from.z - (g.z + 0.3)) / Math.max(0.1, from.z - t.z), 0, 1);
        const at = from.clone().lerp(t, k).applyMatrix4(inv);
        const P = g.pose.points;
        return Math.min(at.distanceTo(P.glovePocket), at.distanceTo(P.blockerCentre), at.distanceTo(P.chest) - 0.12,
          at.distanceTo(P.knee_L) - 0.15, at.distanceTo(P.knee_R) - 0.15);
      };
      for (let i = 0; i < 2; i++) { const other = pick(weighted); if (covered(other) > covered(choice)) choice = other; }
    }
    return choice;
  }

  function release(S, hooks, rebound) {
    const sk = rebound ? S.crasher : S.shooter, plan = S.plan, mode = S.settings.mode;
    const type = rebound ? 'rebound' : plan.type;
    const from = rebound ? S.puck.p.clone() : sk.puck.clone().applyMatrix4(skaterMatrix(sk));
    from.y = Math.max(from.y, PUCK_H + 0.02);
    const zone = !rebound && plan.aimZone ? plan.aimZone : chooseTarget(S, from, mode === 'training');
    const noise = plan.warm && !rebound ? 0.02 : lerp(0.075, 0.045, plan.p);
    const target = V((zone.x + (rng() - 0.5) * 2 * noise) * S.mirror, Math.max(0.05, zone.y + (rng() - 0.5) * noise), -0.08);
    const wild = mode !== 'training' && mode !== 'shootout' && !rebound && !plan.warm && rng() < 0.07;
    if (wild) { if (rng() < 0.5) target.x = Math.sign(target.x || 1) * (1.0 + rng() * 0.3); else target.y = 1.27 + rng() * 0.25; }
    const scale = plan.warm && !rebound ? plan.frac : { rookie: tune.rookieScale, pro: tune.proScale, nhl: 1 }[S.settings.speed];
    const base = rebound ? 46 : tune[(type === 'deke' || type === 'onetimer' ? 'snap' : type) + 'Mph'];
    const mph = base * scale * (0.93 + rng() * 0.12) * (plan.warm ? 1 : lerp(0.93, 1.05, plan.p)) * (type === 'deke' ? 0.8 : 1);
    const speed = mph * MPH;
    const flight = from.distanceTo(target) / speed;
    const v = target.clone().sub(from).divideScalar(flight);
    v.y += 0.5 * G * flight;
    Object.assign(S.puck, { live: true, held: false, visible: true, inNet: false });
    S.puck.p.copy(from); S.puck.v.copy(v);
    S.dived = S.goalie.diving;
    S.shot = { type, mph, zone: zone.name, t: 0, touched: null, touchT: 0, slowT: 0, rebound: !!rebound, spot: plan.spot, flight };
    S.phase = 'flight';
    sk.follow = 0.01;
    S.demo.react = 0.075 + rng() * 0.07 + (rng() < 0.12 ? 0.22 : 0);
    S.demo.errX = (rng() - 0.5) * 0.14; S.demo.errY = (rng() - 0.5) * 0.12;
    if (rng() < 0.10) { S.demo.errX += (rng() < 0.5 ? -1 : 1) * 0.34; }
    hooks.sound('shot', clamp(mph / 75, 0.5, 1.3));
    if (S.settings.speed === 'rookie' || plan.warm && !rebound) {
      const k = clamp((from.z - (S.goalie.z + 0.45)) / (from.z - target.z), 0, 1);
      const t = k * flight, at = from.clone().addScaledVector(v, t); at.y = Math.max(0.08, at.y - 0.5 * G * t * t);
      hooks.target(at);
    }
  }

  // ---------------------------------------------------------------- the puck
  const BOXES = [
    ['g_pad_L', [-0.142, -0.12, 0.02], [0.142, 0.715, 0.172], 'pad', 0.30, 0.20],
    ['g_pad_R', [-0.142, -0.12, 0.02], [0.142, 0.715, 0.172], 'pad', 0.30, 0.20],
    ['g_blocker', [-0.102, -0.145, 0.040], [0.102, 0.236, 0.096], 'blocker', 0.46, 0.10],
    ['g_stick', [-0.045, -0.66, -0.014], [0.045, -0.08, 0.014], 'stick', 0.36, 0.20],
    ['g_stick', [-0.017, -0.08, -0.012], [0.017, 0.80, 0.012], 'stick', 0.36, 0.20],
    ['g_blade', [-0.045, 0.0, -0.012], [0.392, 0.095, 0.034], 'stick', 0.34, 0.25],
    ['g_catcher', [-0.095, -0.10, -0.012], [0.095, 0.02, 0.042], 'glove', 0.20, 0.40],
    ['g_head', [-0.066, -0.075, 0.09], [0.066, 0.01, 0.115], 'mask', 0.20, 0.30],
  ];
  const CAPSULES = [
    ['belly', 'chest', 0.205, 'body'], ['chest', 'shoulder_L', 0.12, 'body'], ['chest', 'shoulder_R', 0.12, 'body'],
    ['head', 'head', 0.130, 'mask'], ['shoulder_L', 'elbow_L', 0.082, 'body'], ['shoulder_R', 'elbow_R', 0.082, 'body'],
    ['elbow_L', 'wrist_L', 0.062, 'body'], ['elbow_R', 'wrist_R', 0.062, 'body'], ['hip_L', 'knee_L', 0.108, 'pants'],
    ['hip_R', 'knee_R', 0.108, 'pants'], ['hip_L', 'hip_R', 0.15, 'pants'], ['knee_L', 'ankle_L', 0.070, 'pad'], ['knee_R', 'ankle_R', 0.070, 'pad'],
  ];
  const SOFT = { body: [0.07, 0.55], mask: [0.28, 0.20], pants: [0.08, 0.5], pad: [0.3, 0.2] };

  function bounce(v, n, e, friction) {
    const vn = v.dot(n);
    if (vn >= 0) return false;
    const normal = n.clone().multiplyScalar(vn);
    const tang = v.clone().sub(normal);
    v.copy(tang.multiplyScalar(1 - friction)).addScaledVector(normal, -e);
    return true;
  }

  // Everything is tested in goalie space, where the pose was built.
  function hitGoalie(S, h, hooks) {
    const g = S.goalie, m = goalieMatrix(S), inv = m.clone().invert(), rot = new THREE.Matrix3().setFromMatrix4(m), irot = rot.clone().transpose();
    const p = S.puck.p.clone().applyMatrix4(inv), v = S.puck.v.clone().applyMatrix3(irot);
    const nodes = g.pose.nodes, P = g.pose.points;
    let hit = null;

    // the catching glove: the pocket and trap swallow the puck
    const cm = nodes.g_catcher, q = p.clone().applyMatrix4(cm.clone().invert());
    const rx = q.x / 0.190, ry = (q.y - 0.215) / 0.215, rz = (q.z + 0.015) / 0.125;
    if (rx * rx + ry * ry + rz * rz < 1 && q.z > -0.115) {
      const speed = v.length(), edge = Math.hypot(rx, ry);
      const qv = v.clone().applyMatrix3(new THREE.Matrix3().setFromMatrix4(cm).transpose());
      if (qv.z < 2) {
        if (edge < 0.78 || speed < 17) {
          S.puck.held = true; S.puck.live = false;
          S.caughtAt = V(q.x * 0.3, clamp(q.y, 0.16, 0.26), -0.052); // it settles into the pocket
          return 'catch';
        }
        hit = 'bobble'; v.multiplyScalar(0.16); v.y = Math.min(v.y, 0.4); v.z = Math.abs(v.z) * 0.5 + 0.8;
      }
    }

    if (!hit) for (const [name, lo, hi, kind, e, fr] of BOXES) {
      const node = nodes[name], ni = node.clone().invert();
      const a = p.clone().applyMatrix4(ni);
      const c = V(clamp(a.x, lo[0], hi[0]), clamp(a.y, lo[1], hi[1]), clamp(a.z, lo[2], hi[2]));
      let n = a.clone().sub(c), dist = n.length(), pen = PUCK_R - dist;
      if (pen <= 0) continue;
      if (dist < 1e-5) {
        const faces = [[a.x - lo[0], -1, 0, 0], [hi[0] - a.x, 1, 0, 0], [a.y - lo[1], 0, -1, 0], [hi[1] - a.y, 0, 1, 0], [a.z - lo[2], 0, 0, -1], [hi[2] - a.z, 0, 0, 1]].sort((x, y) => x[0] - y[0]);
        n = V(faces[0][1], faces[0][2], faces[0][3]); pen = faces[0][0] + PUCK_R;
      } else n.divideScalar(dist);
      n.applyMatrix3(new THREE.Matrix3().setFromMatrix4(node)).normalize();
      p.addScaledVector(n, pen + 0.001);
      const surface = kind === 'blocker' ? g.blockVel : kind === 'glove' ? g.gloveVel : null;
      if (surface) v.sub(surface);
      const soft = kind === 'pad' && S.settings.speed === 'rookie' ? 0.6 : 1;
      if (bounce(v, n, e * soft, fr)) {
        hit = kind;
        if (kind === 'blocker') { v.x -= 2.6; v.y += 0.5; }     // turn the wrist: steer it to the corner
        if (kind === 'pad') { v.y *= 0.6; }
        if (kind === 'stick') { v.x += (p.x >= 0 ? 1.6 : -1.6); }
      }
      if (surface) v.addScaledVector(surface, 0.6);
      break;
    }

    if (!hit) for (const [an, bn, radius, kind] of CAPSULES) {
      const a = P[an], b = P[bn], ab = b.clone().sub(a);
      const t = ab.lengthSq() > 1e-6 ? clamp(p.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1) : 0;
      const n = p.clone().sub(a.clone().addScaledVector(ab, t));
      const dist = n.length(), pen = radius + PUCK_R * 0.6 - dist;
      if (pen <= 0 || dist < 1e-5) continue;
      n.divideScalar(dist);
      p.addScaledVector(n, pen + 0.001);
      const [e, fr] = SOFT[kind];
      if (bounce(v, n, e, fr)) hit = kind;
      break;
    }

    if (hit) {
      S.puck.p.copy(p.applyMatrix4(m));
      S.puck.v.copy(v.applyMatrix3(rot));
    }
    return hit;
  }

  function hitFrame(S, hooks) {
    const p = S.puck.p, v = S.puck.v, hx = NET.halfW + NET.post, hy = NET.height + NET.post;
    for (const [a, b] of [[V(-hx, 0, 0), V(-hx, hy, 0)], [V(hx, 0, 0), V(hx, hy, 0)], [V(-hx, hy, 0), V(hx, hy, 0)]]) {
      const ab = b.clone().sub(a), t = clamp(p.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1);
      const n = p.clone().sub(a.addScaledVector(ab, t));
      const d = n.length(), pen = NET.post + PUCK_H * 1.6 - d;
      if (pen <= 0 || d < 1e-5) continue;
      n.divideScalar(d);
      p.addScaledVector(n, pen + 0.001);
      if (bounce(v, n, 0.62, 0.06)) return true;
    }
    return false;
  }

  function movePuck(S, dt, hooks) {
    const P = S.puck, p = P.p, v = P.v;
    const n = clamp(Math.ceil(v.length() * dt / 0.022), 1, 48), h = dt / n;
    for (let i = 0; i < n; i++) {
      const before = p.clone();
      v.y -= G * h;
      p.addScaledVector(v, h);
      if (p.y < PUCK_H) {
        p.y = PUCK_H;
        if (v.y < 0) { if (v.y < -1.6) hooks.sound('ice'); v.y = v.y < -0.8 ? -v.y * 0.22 : 0; }
        v.x *= 1 - 0.85 * h; v.z *= 1 - 0.85 * h;
      }
      if (P.inNet) {
        v.multiplyScalar(Math.exp(-14 * h));
        p.z = Math.max(p.z, -0.92 + 0.3 * p.y);
        p.x = clamp(p.x, -0.95, 0.95);
        continue;
      }
      if (hitFrame(S, hooks)) {
        hooks.sound('ping');
        if (S.shot) S.shot.post = true;
      }
      if (before.z > -PUCK_R && p.z <= -PUCK_R && Math.abs(p.x) < NET.halfW && p.y < NET.height) {
        P.inNet = true;
        hooks.net(p, clamp(v.length() * 0.008, 0.04, 0.22));
        v.multiplyScalar(0.3);
        return 'goal';
      }
      // the outside of the net, from behind and from the sides
      if (p.z < -0.03 && p.z > -1.15 && Math.abs(p.x) < 1.02 && p.y < 1.25 && !(before.z > -0.03 && Math.abs(before.x) < NET.halfW)) {
        if (Math.abs(before.x) >= 1.02) { p.x = Math.sign(before.x) * 1.021; v.x *= -0.15; v.z *= 0.4; hooks.sound('net'); }
      }
      const R = BlueWorld.RINK;
      if (p.z < R.back + PUCK_R || Math.abs(p.x) > R.halfW - PUCK_R || p.z > 30) {
        if (p.z < R.back + PUCK_R) { p.z = R.back + PUCK_R; v.z *= -0.45; hooks.sound('boards'); }
        if (Math.abs(p.x) > R.halfW - PUCK_R) { p.x = Math.sign(p.x) * (R.halfW - PUCK_R); v.x *= -0.45; hooks.sound('boards'); }
      }
      if (S.shot && !P.held) {
        const part = hitGoalie(S, h, hooks);
        if (part === 'catch') return 'catch';
        if (part && (!S.shot.touched || S.shot.t - S.shot.touchT > 0.09)) {
          if (!S.shot.touched) S.shot.touched = part;
          S.shot.touchT = S.shot.t;
          hooks.sound(part === 'bobble' ? 'glove' : part === 'pants' ? 'body' : part);
          hooks.target(null);
        }
      }
    }
    return null;
  }

  // ---------------------------------------------------------------- results of a shot
  const PART_LABEL = { catch: 'GLOVE SAVE', bobble: 'GLOVE SAVE', glove: 'GLOVE SAVE', pad: 'PAD SAVE', blocker: 'BLOCKER SAVE', stick: 'STICK SAVE', body: 'CHEST SAVE', mask: 'OFF THE MASK', pants: 'BODY SAVE' };

  function finish(S, kind, hooks, part) {
    const shot = S.shot, what = `${Math.round(shot.mph)} mph ${TYPE_NAMES[shot.type]}`;
    const primary = !shot.rebound;
    if (kind === 'goal') {
      S.goals++; S.faced++; S.streak = 0;
      S.msg = { title: 'GOAL', sub: `${what}, ${shot.zone}${shot.touched ? ', off your ' + (shot.touched === 'pants' ? 'body' : shot.touched) : ''}`, good: false, t: 1.7 };
      hooks.sound('horn'); hooks.sound('groan'); hooks.goal();
    } else if (kind === 'save') {
      const key = part || shot.touched;
      S.saves++; S.faced++; S.streak++;
      S.bestStreak = Math.max(S.bestStreak, S.streak);
      S.byPart[key === 'catch' || key === 'bobble' ? 'glove' : key] = (S.byPart[key === 'catch' || key === 'bobble' ? 'glove' : key] || 0) + 1;
      S.fastestSave = Math.max(S.fastestSave, Math.round(shot.mph));
      S.msg = { title: PART_LABEL[key] || 'SAVE', sub: `${what}, ${shot.zone}`, good: true, t: 1.5 };
      if (S.streak % 5 === 0 || key === 'catch' && shot.mph > 55) hooks.sound('cheer');
    } else {
      S.misses++;
      S.msg = { title: shot.post ? 'OFF THE IRON' : 'WIDE', sub: what, good: true, t: 1.3 };
    }
    const z = S.byZone[shot.zone] || (S.byZone[shot.zone] = [0, 0]);
    if (kind !== 'miss') { z[kind === 'save' ? 0 : 1]++; }
    S.log.push({ n: S.faced, dived: !!(S.goalie.diving || S.goalie.dive > 0), t: +S.t.toFixed(2), type: shot.type, mph: Math.round(shot.mph), zone: shot.zone, result: kind, part: part || shot.touched || '' });
    if (primary && kind !== 'miss') S.attempts++;
    if (!primary && shot.countsAttempt) S.attempts++;
    S.score = S.saves;
    S.phase = 'after'; S.phaseT = kind === 'goal' ? 1.9 : part === 'catch' ? 1.6 : 1.15;
    S.shot = Object.assign(shot, { done: true });
    hooks.target(null);
  }

  function maybeRebound(S, hooks) {
    const p = S.puck.p, speed = S.puck.v.length();
    if (S.settings.mode === 'shootout' || S.shot.rebound || S.crasher.visible || S.shot.triedRebound) return;
    if (S.shot.t - S.shot.touchT < 0.22) return;
    if (p.z > 0.4 && p.z < 4.2 && Math.abs(p.x) < 3.2 && speed < 9) {
      S.shot.triedRebound = true;
      if (!S.plan.warm && rng() < tune.reboundChance * lerp(0.6, 1.25, S.plan.p)) {
        // the first save counts now; the man crashing the net takes a new shot
        const first = S.shot;
        finish(S, 'save', hooks);
        const c = S.crasher, side = p.x >= 0 ? 1 : -1;
        Object.assign(c, skater(), { visible: true, hand: rng() < 0.5 ? 1 : -1, x: clamp(p.x + side * 1.4, -5, 5), z: p.z + 2.3 });
        faceTo(c, p.x, p.z);
        S.phase = 'crash'; S.phaseT = 1.2; S.shot = first; S.shot.done = false;
        S.msg.sub += ' — rebound!';
      }
    }
  }

  function step(S, dt, hooks) {
    S.t += dt;
    if (S.msg.t > 0) S.msg.t -= dt;
    const input = S.input || { mx: 0, mz: 0, down: false, aim: null };
    updateGoalie(S, dt, input, hooks);
    const sh = S.shooter, cr = S.crasher, plan = S.plan;
    S.phaseT -= dt;
    if (sh.follow > 0 && sh.follow < 1) { sh.follow = Math.min(1, sh.follow + dt * 7); sh.puck.z += dt * 1.2; sh.blade = sh.puck.clone().setY(PUCK_H + sh.follow * 0.7); }

    if (S.phase === 'banner') { if (S.phaseT <= 0) newShot(S, hooks); }
    else if (S.phase === 'ready') {
      if (plan.type === 'onetimer') carry(S, cr); else carry(S, sh);
      if (S.phaseT <= 0) { S.phase = 'approach'; S.phaseT = 3; }
    } else if (S.phase === 'approach') {
      if (plan.path) {
        const [x, z] = plan.path[plan.seg];
        sh.puck.set(-0.45 + Math.sin(S.t * 9) * 0.22, PUCK_H, 0.75);
        const near = skateToward(sh, x, z, plan.seg >= 3 ? 4.6 : 6.6, dt);
        faceTo(sh, plan.seg >= 3 ? 0 : x * 0.3, 0);
        carry(S, sh);
        // a poke check takes it off their stick
        const g = S.goalie;
        if (g.poke > 0.55 && S.puck.p.distanceTo(g.pose.points.toe.clone().applyMatrix4(goalieMatrix(S))) < 0.62) {
          S.shot = { type: 'deke', mph: 0, zone: 'poke check', t: 0, touched: 'stick', rebound: false };
          S.puck.held = false; S.puck.live = true; S.puck.v.set((S.puck.p.x >= g.x ? 1 : -1) * 5, 0.5, 3);
          hooks.sound('stick');
          finish(S, 'save', hooks, 'stick'); S.msg.title = 'POKE CHECK'; S.msg.sub = 'you took it off their stick';
        } else if (near) { plan.seg++; if (plan.seg >= plan.path.length) beginWindup(S, hooks); }
      } else {
        sh.puck.set(-0.45 + Math.sin(S.t * 8) * 0.12, PUCK_H, 0.75);
        const there = skateToward(sh, plan.x, plan.z, plan.type === 'onetimer' ? 3.0 : 5.6, dt);
        faceTo(sh, 0, 0);
        if (plan.type === 'onetimer') {
          carry(S, cr);
          if (there) {
            // the pass across: you have to push over before the shot
            const to = V(-0.66, PUCK_H, 0.45).applyMatrix4(skaterMatrix(sh));
            S.pass = { from: S.puck.p.clone(), to, t: 0, T: Math.max(0.28, S.puck.p.distanceTo(to) / 17) };
            S.phase = 'pass'; S.phaseT = S.pass.T;
            cr.follow = 0.01; hooks.sound('pass');
          }
        } else { carry(S, sh); if (there) beginWindup(S, hooks); }
      }
    } else if (S.phase === 'pass') {
      const pass = S.pass;
      pass.t += dt;
      S.puck.p.lerpVectors(pass.from, pass.to, clamp(pass.t / pass.T, 0, 1));
      sh.glide = Math.max(0, sh.glide - dt * 6);
      sh.windup = Math.min(1, pass.t / pass.T); sh.slap = 1;
      sh.puck.set(-0.66, PUCK_H, 0.45);
      sh.blade = sh.puck.clone().add(V(-0.2 * sh.windup, 0.95 * sh.windup, -0.85 * sh.windup));
      if (pass.t >= pass.T) { S.phase = 'windup'; S.windupLength = S.phaseT = 0.16; S.onetime = true; }
    } else if (S.phase === 'windup') {
      const k = clamp(1 - S.phaseT / S.windupLength, 0, 1);
      if (S.onetime) { sh.blade = sh.puck.clone().add(V(-0.2 * (1 - k), 0.95 * (1 - k), -0.85 * (1 - k))); sh.puck.set(-0.66, PUCK_H, 0.45); }
      else animateWindup(S, k);
      carry(S, sh);
      if (S.phaseT <= 0) { S.onetime = false; sh.blade = sh.puck; release(S, hooks); }
    } else if (S.phase === 'crash') {
      movePuck(S, dt, hooks);
      cr.puck.set(-0.45, PUCK_H, 0.7);
      const reach = skateToward(cr, S.puck.p.x + Math.sin(cr.yaw + 1.57) * 0.5 * cr.hand - Math.sin(cr.yaw) * 0.6, S.puck.p.z - Math.cos(cr.yaw) * 0.6, 6.2, dt);
      faceTo(cr, S.puck.p.x, S.puck.p.z);
      cr.blade = cr.puck;
      if (S.puck.inNet) { S.shot.rebound = true; finish(S, 'goal', hooks); }
      else if (S.puck.held) { S.phase = 'after'; S.phaseT = 0.8; }
      else if ((reach || S.phaseT <= 0) && S.puck.p.z > 0.25 && S.puck.p.distanceTo(V(cr.x, 0, cr.z)) < 1.8) { S.shot = null; release(S, hooks, true); }
      else if (S.phaseT <= 0) { S.phase = 'after'; S.phaseT = 0.6; S.msg.sub = 'rebound cleared'; }
    } else if (S.phase === 'flight') {
      const shot = S.shot;
      shot.t += dt;
      const result = movePuck(S, dt, hooks);
      W_spin(dt);
      if (result === 'goal') finish(S, 'goal', hooks);
      else if (result === 'catch') { finish(S, 'save', hooks, 'catch'); hooks.later('whistle', 0.35); }
      else {
        const p = S.puck.p, speed = S.puck.v.length();
        shot.slowT = speed < 1.6 ? shot.slowT + dt : 0;
        if (shot.touched) {
          maybeRebound(S, hooks);
          if (S.phase === 'flight' && (shot.slowT > 0.55 || p.z > 9 || Math.abs(p.x) > 6 || p.z < -0.25 || shot.t - shot.touchT > 2.2)) {
            if (shot.slowT > 0.55 && p.z < 3) hooks.sound('whistle');
            finish(S, 'save', hooks);
          }
        } else if (p.z < -0.3 || Math.abs(p.x) > 8 || shot.t > 3 || (shot.slowT > 0.5 && shot.t > 0.8)) finish(S, 'miss', hooks);
      }
    } else if (S.phase === 'after') {
      if (S.puck.live) movePuck(S, dt, hooks);
      if (S.phaseT <= 0) advance(S, hooks);
    }

    // a caught puck rides in the glove
    if (S.puck.held && S.caughtAt && (S.phase === 'after' || S.phase === 'crash' || S.phase === 'flight')) {
      S.puck.p.copy(S.caughtAt).applyMatrix4(S.goalie.pose.nodes.g_catcher).applyMatrix4(goalieMatrix(S));
    }
    for (const sk of [sh, cr]) if (sk.visible) updateSkater(sk, dt, sk === sh && (S.phase === 'windup' || S.phase === 'flight') ? plan.look : null);
  }
  const W_spin = dt => BlueWorld.spinPuck(dt);

  function advance(S, hooks) {
    S.caughtAt = null;
    if (S.attempts >= S.total) { S.done = true; S.phase = 'done'; hooks.done(); return; }
    if (S.settings.mode === 'match') {
      const per = Math.ceil(S.total / 3), period = Math.min(3, Math.floor(S.attempts / per) + 1);
      if (period !== S.period) {
        S.period = period; S.phase = 'banner'; S.phaseT = 2.0;
        S.msg = { title: `PERIOD ${period}`, sub: `${S.saves} saves on ${S.faced} shots`, good: true, t: 1.9 };
        S.shooter.visible = S.crasher.visible = false; S.puck.visible = false;
        hooks.sound('whistle'); hooks.clearIce();
        return;
      }
    }
    newShot(S, hooks);
  }

  // ---------------------------------------------------------------- the demo goalie
  function autoInput(S) {
    const g = S.goalie, P = S.puck, plan = S.plan;
    const input = { mx: 0, mz: 0, sprint: false, down: false, paddle: false, poke: false, aim: null };
    const flying = (S.phase === 'flight' || S.phase === 'crash') && S.shot && !P.held;
    let wantX = 0, wantZ = 1.0;
    if (P.visible && !P.inNet) {
      const depth = plan.type === 'deke' && P.p.z < 7 ? clamp(P.p.z - 2.2, 0.4, 1.4) : 1.05;
      wantZ = depth;
      wantX = clamp(P.p.x * (depth / Math.max(P.p.z, 1.6)), -0.75, 0.75);
    }
    if (!flying) {
      input.mx = clamp((wantX - g.x) * 4, -1, 1); input.mz = clamp((wantZ - g.z) * 4, -1, 1);
      if (Math.abs(input.mx) < 0.08) input.mx = 0;
      if (Math.abs(input.mz) < 0.08) input.mz = 0;
      input.sprint = Math.abs(wantX - g.x) > 0.5 || S.phase === 'pass';
      if (plan.type === 'deke' && S.phase === 'approach' && P.p.z < g.z + 1.7 && !S.demo.poked) { input.poke = true; S.demo.poked = true; }
    } else if (S.shot.t > S.demo.react) {
      const inv = goalieMatrix(S).invert(), rot = new THREE.Matrix3().setFromMatrix4(goalieMatrix(S)).transpose();
      const p = P.p.clone().applyMatrix4(inv), v = P.v.clone().applyMatrix3(rot);
      if (v.z < -0.5 && p.z > 0.3) {
        const t = clamp((p.z - 0.42) / -v.z, 0, 1.2);
        const y = Math.max(0.05, p.y + v.y * t - 0.5 * G * t * t), x = p.x + v.x * t;
        S.demo.aim = { x: clamp(x * 0.96 + S.demo.errX, -1.1, 1.1), y: clamp(y + S.demo.errY, 0.1, 1.7) };
        S.demo.low = y < 0.5;
        if (y < 0.5 && Math.abs(x) > 0.62) S.demo.slide = Math.sign(x * S.mirror);
        else S.demo.slide = 0;
      }
      input.aim = S.demo.aim;
      input.down = S.demo.low;
      if (S.demo.aim && !g.diving && Math.abs(S.demo.aim.x) > (S.settings.showboat ? 0.52 : 0.78) && S.shot.t < 0.5) input.dive = Math.sign(S.demo.aim.x) * S.mirror;
      input.mx = S.demo.slide || 0;
    } else { S.demo.aim = null; S.demo.low = false; S.demo.slide = 0; }
    if (S.phase === 'after' && S.demo.low && S.phaseT > 0.7) input.down = true;
    return input;
  }

  globalThis.BlueGame = { create, ZONES, SPOTS, TYPE_NAMES, goalieMatrix, skaterMatrix };
})();
