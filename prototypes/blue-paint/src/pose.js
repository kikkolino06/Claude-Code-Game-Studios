// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does stopping a puck through the mask feel tense and fair?
// Date: 2026-12-29
//
// Body posing: turns a few numbers (where the hands are, how deep the butterfly is)
// into a matrix for every model node. Pure math on THREE, shared by the game and by
// tools/render_stills.py, so the renders show exactly what the game shows.
//
// Goalie space: the goalie catches LEFT, faces +z, their left is +x. A right-catching
// goalie is this pose mirrored in x by the game.
(function () {
  'use strict';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const vlerp = (a, b, t) => a.clone().lerp(b, t);
  const UP = V(0, 1, 0), FWD = V(0, 0, 1);

  function frame(origin, yAxis, zHint) {
    const y = yAxis.clone().normalize();
    let z = zHint.clone().addScaledVector(y, -zHint.dot(y));
    if (z.lengthSq() < 1e-8) z = V(1, 0, 0).addScaledVector(y, -y.x);
    z.normalize();
    const x = new THREE.Vector3().crossVectors(y, z);
    return new THREE.Matrix4().makeBasis(x, y, z).setPosition(origin);
  }
  // A limb segment hangs along -y from its joint toward the next one.
  const seg = (a, b, zHint) => frame(a, a.clone().sub(b), zHint);

  // Two bones from s toward t; the middle joint bends toward pole.
  function twoBone(s, t, l1, l2, pole) {
    const dir = t.clone().sub(s);
    const d = clamp(dir.length(), Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.004);
    dir.normalize();
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
    const mid = s.clone().addScaledVector(dir, a).addScaledVector(side, h);
    const end = s.clone().addScaledVector(dir, d);
    return { mid, end };
  }

  // in: {b, pd, poke, glove:V, block:V, look:V, leanX, push, tall, crouch, flip, ext}
  // crouch: knees and back bend to reach down; flip: catcher turned fingers-down;
  // ext: -1..1, in the butterfly, one pad kicks out toward that side
  // close: 0..1, the catching glove folds shut
  // dive: 0..1, laid out toward diveSide (+1 glove side), reaching at height diveH
  const turn = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
  function goalie(p, body) {
    const b = clamp(p.b || 0, 0, 1), pd = clamp(p.pd || 0, 0, 1), poke = clamp(p.poke || 0, 0, 1);
    const lean = clamp(p.leanX || 0, -1, 1), tall = clamp(p.tall || 0, 0, 1); // tall: standing at ease
    const out = {}, pts = {};

    const crouch = clamp(p.crouch || 0, 0, 1), flip = clamp(p.flip || 0, 0, 1), ext = clamp(p.ext || 0, -1, 1);
    const pelvisPos = V(lean * 0.11, lerp(lerp(0.875, 0.545, b) - pd * 0.05 - crouch * 0.20 * (1 - b), 1.005, tall), lerp(-0.07, -0.02, b));
    const pitch = lerp(lerp(0.46, 0.20, b) + pd * 0.22 + poke * 0.30 + crouch * 0.24, 0.05, tall);
    const pelvisQ = turn(pitch * 0.4, lean * 0.10, -lean * 0.12);
    const d = clamp(p.dive || 0, 0, 1), ds = p.diveSide < 0 ? -1 : 1;
    const aimH = clamp(p.diveH === undefined ? 0.45 : p.diveH, 0.10, 1.30), hi = clamp((aimH - 0.35) / 0.9, 0, 1);
    if (d > 0) {
      pelvisPos.lerp(V(-ds * 0.10, lerp(0.30, 0.58, hi), -0.02), d);
      pelvisQ.slerp(turn(0.12, 0, -ds * lerp(1.25, 0.75, hi)), d);
    }
    out.g_pelvis = new THREE.Matrix4().compose(pelvisPos, pelvisQ, V(1, 1, 1));
    const waist = V(0, 0.130, 0).applyMatrix4(out.g_pelvis);
    const chestQ = turn(pitch, lean * 0.16, -lean * 0.24);
    if (d > 0) chestQ.slerp(turn(0.22, 0, -ds * lerp(1.45, 0.90, hi)), d);
    out.g_chest = new THREE.Matrix4().compose(waist, chestQ, V(1, 1, 1));
    const neck = V(0, 0.515, -0.004).applyMatrix4(out.g_chest);
    pts.chest = V(0, 0.28, 0.04).applyMatrix4(out.g_chest);
    pts.belly = V(0, 0.05, 0.03).applyMatrix4(out.g_chest);

    // head and eyes follow the puck
    const eyeGuess = neck.clone().add(V(0, 0.15, 0.06));
    const to = (p.look || V(0, 0, 8)).clone().sub(eyeGuess);
    const yaw = clamp(Math.atan2(to.x, to.z), -1.15, 1.15);
    const down = clamp(-Math.atan2(to.y, Math.hypot(to.x, to.z)), -0.45, 0.75);
    const headQ = turn(down * 0.7, yaw * 0.85, -ds * d * 0.55);
    out.g_head = new THREE.Matrix4().compose(neck, headQ, V(1, 1, 1));
    pts.head = V(0, 0.15, 0.0).applyMatrix4(out.g_head);
    pts.eye = V(0, 0.152, 0.075).applyMatrix4(out.g_head);

    // arms: glove side is +1 (left), blocker side -1
    const glove = p.glove.clone();
    const block = vlerp(p.block, V(-0.40, 0.135, 0.52), pd);
    block.z += poke * 0.28;
    if (d > 0) { // the hand on the side you dive to reaches; the other trails across
      const lead = V(ds * clamp((p.diveX || 1.05) - 0.16, 0.42, 0.90), aimH, 0.36), trail = V(ds * 0.22, lerp(0.16, 0.50, hi), 0.54);
      glove.lerp(ds > 0 ? lead : trail, d); block.lerp(ds > 0 ? trail : lead, d);
    }
    const sw = body.shoulderWidth / 2 - 0.012;
    const arms = [['L', 1, glove], ['R', -1, block]];
    for (const [s, side, target] of arms) {
      const shoulder = V(side * sw, 0.415, -0.012).applyMatrix4(out.g_chest);
      const ik = twoBone(shoulder, target, body.upperArm, body.forearm, vlerp(V(side * 0.85, -0.55, -0.45), V(-ds * 0.2, -0.4, -0.9), d));
      out['g_uparm_' + s] = seg(shoulder, ik.mid, FWD);
      out['g_forearm_' + s] = seg(ik.mid, ik.end, FWD);
      pts['shoulder_' + s] = shoulder; pts['elbow_' + s] = ik.mid; pts['wrist_' + s] = ik.end;
    }
    const face = (from) => {
      const d = (p.look || V(0, 0.5, 8)).clone().sub(from).normalize();
      return V(d.x * 0.45, d.y * 0.35, 1).normalize();
    };
    // catcher: palm to the shooter, fingers up and a little out; turns down for low shots
    const gw = pts.wrist_L;
    const low = clamp((0.55 - gw.y) / 0.45, 0, 1), across = clamp((0.25 - gw.x) / 0.5, 0, 1);
    const reachUp = V(0.30 + low * 0.9 - across * 0.4, 1 - low * 1.1, 0.10).normalize();
    const gUp = vlerp(vlerp(reachUp, V(0.62, -0.78, 0.10).normalize(), flip * (1 - low * 0.5)), V(0.75, -0.55, 0.25), tall).normalize();
    const show = clamp(p.show || 0, 0, 1); // after a catch: the pocket is turned to your own eyes
    const palm = tall > 0.5 ? V(0.12, 0.05, -1) : vlerp(face(gw), pts.eye.clone().sub(gw).normalize(), show).normalize();
    if (d > 0) gUp.lerp(ds > 0 ? V(0.95, 0.30, 0) : V(0.25, 0.92, 0.1), d).normalize();
    out.g_catcher = frame(gw, vlerp(gUp, V(0.35, 0.94, 0.0), show).normalize(), palm);
    // the two halves of the pocket fold toward each other around the puck
    const close = clamp(p.close || 0, 0, 1), hinge = -0.055;
    const fold = angle => out.g_catcher.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, hinge))
      .multiply(new THREE.Matrix4().makeRotationY(angle)).multiply(new THREE.Matrix4().makeTranslation(0, 0, -hinge));
    out.g_catch_t = fold(close * 1.22);
    out.g_catch_f = fold(-close * 1.80); // the finger side wraps right over the thumb
    pts.glovePocket = V(0.0, 0.215, -0.045).applyMatrix4(out.g_catcher);
    pts.gloveTrap = V(-0.02, 0.33, -0.01).applyMatrix4(out.g_catcher);
    // blocker board stays square to the shooter
    const bw = pts.wrist_R;
    const bUp = V(-0.10 + tall * 0.66, 1, 0.02 + pd * 0.1).normalize();
    if (d > 0) bUp.lerp(ds < 0 ? V(-0.75, 0.65, 0) : V(0.15, 1, 0), d).normalize();
    out.g_blocker = frame(bw, bUp, face(bw));
    pts.blockerCentre = V(0, 0.045, 0.075).applyMatrix4(out.g_blocker);

    // stick: hangs from the blocker hand to a heel on the ice in front of the five-hole
    const heelAim = vlerp(vlerp(vlerp(V(-0.15, 0.0, 0.62), V(0.20, 0.02, 0.52), pd), V(-0.12, 0.0, 1.55), poke), V(0.52, 0.34, 0.62), tall);
    if (d > 0) heelAim.lerp(ds < 0 ? V(-1.75, 0.02, 0.50) : V(0.30, 0.02, 0.68), d);
    const reach = 26 * 0.0254;
    let dir = heelAim.clone().sub(bw).normalize();
    let heel = bw.clone().addScaledVector(dir, reach);
    if (heel.y < 0.001) {
      const dy = Math.min(bw.y, reach);
      const flat = Math.sqrt(Math.max(0, reach * reach - dy * dy));
      const h = V(heelAim.x - bw.x, 0, heelAim.z - bw.z).normalize().multiplyScalar(flat);
      heel = V(bw.x + h.x, bw.y - dy, bw.z + h.z);
      dir = heel.clone().sub(bw).normalize();
    }
    out.g_stick = frame(bw, dir.clone().negate(), FWD);
    out.g_blade = frame(heel, V(-0.28 * tall, 1, 0), V(-0.05 - poke * 0.1, 0, 1));
    pts.heel = heel.clone();
    pts.toe = V(15.5 * 0.0254, 0.045, 0.028).applyMatrix4(out.g_blade);
    pts.paddleTop = vlerp(bw, heel, 0.12);

    // legs, pads and skates
    for (const [s, side] of [['L', 1], ['R', -1]]) {
      const hip = V(side * 0.108, -0.005, 0).applyMatrix4(out.g_pelvis);
      const push = (p.push || 0) * side; // > 0 while this leg pushes off
      const ankleStand = V(side * (lerp(0.315, 0.255, tall) + Math.max(0, push) * 0.10), body.ankleHeight + Math.max(0, -push) * 0.035, -0.015);
      const stand = twoBone(hip, ankleStand, body.thigh, body.shin, V(side * 0.10, 0, 1));
      const kick = Math.max(0, ext * side);
      const kneeDown = V(side * (0.135 + 0.20 * kick), 0.150, 0.135);
      const kneeB = hip.clone().addScaledVector(kneeDown.sub(hip).normalize(), body.thigh);
      const ankleDown = V(side * (0.590 + 0.24 * kick), 0.140, 0.060);
      const ankleB = kneeB.clone().addScaledVector(ankleDown.sub(kneeB).normalize(), body.shin);
      let knee = vlerp(stand.mid, kneeB, b);
      let ankle = vlerp(stand.end, ankleB, b);
      knee.y = Math.max(knee.y, lerp(0.4, 0.14, b));
      const under = side * ds > 0; // diving, the legs trail behind, one on top of the other
      if (d > 0) {
        const kneeD = V(pelvisPos.x - ds * 0.42, under ? 0.15 : 0.38, under ? 0.07 : -0.05);
        const ankleD = V(kneeD.x - ds * 0.44, under ? 0.13 : 0.33, under ? 0.01 : -0.11);
        knee = hip.clone().addScaledVector(knee.lerp(kneeD, d).sub(hip).normalize(), body.thigh);
        ankle = knee.clone().addScaledVector(ankle.lerp(ankleD, d).sub(knee).normalize(), body.shin);
        knee.y = Math.max(knee.y, 0.13); ankle.y = Math.max(ankle.y, 0.12);
      }
      out['g_thigh_' + s] = seg(hip, knee, FWD);
      out['g_shin_' + s] = seg(knee, ankle, FWD);
      const padFace = vlerp(vlerp(V(side * 0.20, 0, 1), V(0, 0, 1), b), V(0, 0.18, 1), d).normalize();
      out['g_pad_' + s] = frame(ankle, knee.clone().sub(ankle), padFace);
      const toes = vlerp(V(side * 0.30, 0, 1), V(side * 1, 0, -0.35), b).normalize();
      out['g_skate_' + s] = frame(ankle, UP, toes);
      pts['knee_' + s] = knee; pts['ankle_' + s] = ankle; pts['hip_' + s] = hip;
    }

    const bone = { b_pelvis: 'g_pelvis', b_chest: 'g_chest', b_head: 'g_head', b_uparm_L: 'g_uparm_L', b_uparm_R: 'g_uparm_R',
      b_forearm_L: 'g_forearm_L', b_forearm_R: 'g_forearm_R', b_thigh_L: 'g_thigh_L', b_thigh_R: 'g_thigh_R',
      b_shin_L: 'g_shin_L', b_shin_R: 'g_shin_R', b_foot_L: 'g_skate_L', b_foot_R: 'g_skate_R',
      b_hand_L: 'g_catcher', b_hand_R: 'g_blocker' };
    for (const k in bone) out[k] = out[bone[k]].clone();
    return { nodes: out, points: pts };
  }

  // A skater with a stick, facing +z (toward the net), shooting right (stick on -x).
  // in: {stride (rad), glide 0..1, windup 0..1, follow 0..1, slap 0..1, puck:V, backhand}
  function shooter(p, body) {
    const out = {}, pts = {};
    const w = p.windup || 0, f = p.follow || 0, slap = p.slap || 0, st = p.stride || 0, moving = p.glide || 0;
    const swing = Math.sin(st) * moving;
    const pelvisPos = V(-0.02 + swing * 0.05, 0.90 - 0.05 * w - 0.03 * f + Math.abs(Math.cos(st)) * 0.02 * moving, 0);
    const twist = -0.45 * w * (1 + slap) * 0.6 + 0.35 * f;
    out.s_pelvis = new THREE.Matrix4().compose(pelvisPos, new THREE.Quaternion().setFromEuler(new THREE.Euler(0.18, twist * 0.5, 0, 'YXZ')), V(1, 1, 1));
    const waist = V(0, 0.125, 0).applyMatrix4(out.s_pelvis);
    const chestQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.52 - 0.12 * f, twist, 0.06 * w, 'YXZ'));
    out.s_chest = new THREE.Matrix4().compose(waist, chestQ, V(1, 1, 1));
    const neck = V(0, 0.515, 0).applyMatrix4(out.s_chest);
    out.s_head = new THREE.Matrix4().compose(neck, new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12 + (p.lookPitch || 0), p.lookYaw || 0, 0, 'YXZ')), V(1, 1, 1));
    pts.head = neck;

    const heel = p.puck.clone();
    const anchor = V(0.10 - 0.10 * w, 0.98 + 0.06 * f, 0.22 - 0.14 * w + 0.14 * f);
    const length = 1.31;
    const dir = anchor.sub(heel).normalize();
    const butt = heel.clone().addScaledVector(dir, length);
    out.s_stick = frame(butt, dir, FWD);
    const open = V(-1, 0, 0.10 - 0.5 * w + 0.8 * f).normalize();
    const z = new THREE.Vector3().crossVectors(open, UP).normalize();
    out.s_blade = frame(heel, UP, z.z < 0 ? z.negate() : z);
    pts.heel = heel; pts.butt = butt;

    const top = butt.clone().lerp(heel, 0.03), bottom = butt.clone().lerp(heel, 0.34);
    for (const [s, side, hand] of [['L', 1, top], ['R', -1, bottom]]) {
      const shoulder = V(side * 0.215, 0.415, -0.012).applyMatrix4(out.s_chest);
      const ik = twoBone(shoulder, hand, body.upperArm, body.forearm + 0.02, V(side * 0.8, -0.6, -0.4));
      out['s_uparm_' + s] = seg(shoulder, ik.mid, FWD);
      out['s_forearm_' + s] = seg(ik.mid, ik.end, FWD);
      const along = heel.clone().sub(butt).normalize();
      out['s_glove_' + s] = frame(ik.end.clone(), V(-side * 0.55, -0.25, 0.8).addScaledVector(along, 0.1), ik.end.clone().sub(shoulder).negate());
    }
    for (const [s, side] of [['L', 1], ['R', -1]]) {
      const hip = V(side * 0.105, -0.005, 0).applyMatrix4(out.s_pelvis);
      const k = Math.sin(st + (side > 0 ? 0 : Math.PI)) * moving;
      const lift = Math.max(0, Math.cos(st + (side > 0 ? 0 : Math.PI))) * 0.07 * moving;
      // standing shot: front foot is the left one for a right-hand shot
      const plant = V(side * 0.30, body.ankleHeight, side > 0 ? 0.22 - 0.1 * w : -0.20 - 0.1 * w);
      const skate = V(side * (0.22 + Math.max(0, -k) * 0.22), body.ankleHeight + lift, k * 0.30);
      const ankle = vlerp(plant, skate, moving);
      if (f > 0 && side < 0) { ankle.y += f * 0.12 * (1 - moving); ankle.z -= f * 0.12; }
      const ik = twoBone(hip, ankle, body.thigh, body.shin, V(side * 0.18, 0, 1));
      out['s_thigh_' + s] = seg(hip, ik.mid, FWD);
      out['s_shin_' + s] = seg(ik.mid, ik.end, FWD);
      out['s_skate_' + s] = frame(ik.end, UP, V(side * 0.28, 0, 1));
    }
    return { nodes: out, points: pts };
  }

  globalThis.BluePose = { goalie, shooter };
})();
