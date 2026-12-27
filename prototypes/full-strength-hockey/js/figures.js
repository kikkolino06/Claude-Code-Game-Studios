// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// One of each kind of person in the game, standing still, for the figures page and the studio.
(function (F) {
  const S = F.S, V = F.V, R = F.R;
  /** A skater standing (or striding, with v) at x, z, facing h, holding his stick. */
  F.standIn = function (info, team, x, z, h, v = {}, blade = [0.5, 1.05]) {
    const s = new Float64Array(S.N), hd = info.hand; F.skateSpec(Object.assign({ speed: 0, ax: 0, az: 0, phase: 0, drive: 0, back: 0, stop: 0, cross: 0, crouch: 0, twist: 0, hand: hd, pump: 0, pitch: 0 }, v), s);
    const an = V.add([s[0], s[1], s[2]], R.apply(R.ry(s[S.CY] * 0.75), [-hd * 0.21, 0.19, 0.35])), st = F.holdStick(s, [blade[0] * hd, 0, blade[1]], hd, an, 0, 0), rf = R.ry(h), z1 = info.size || 1, root = { p: [x, 0, z], f: rf }, look = v.look || { yaw: 0, pitch: 0.08 };
    return { key: team * 100 + info.num, x, z, h, size: z1, kind: 0, root, look, bones: F.solve(s, root, look, false), stick: { o: V.add([x, 0, z], R.apply(rf, V.mul(st.o, z1))), f: R.mul(rf, st.f) }, eye: v.eye || [0, 0], face: v.face || [0, 0, 0.08, 0, 0, 0.2, 0], speed: 0 };
  };
  /** A goalie of a match in one of his moves. */
  F.goalieIn = function (g, x, z, h, move = 'tall', look) {
    g.x = x; g.z = z; g.h = h; g.vx = g.vz = 0; g.head.yaw = h + (look ? look.yaw : 0); g.head.pitch = look ? look.pitch : 0.05; g.move = move; g.s.set(F.SAVES[move]); g.sv.fill(0); g.bones = null; F.goaliePose(g, 1 / 60);
    return { key: g.key, x, z, h, size: 1, kind: 1, root: { p: [x, 0, z], f: R.ry(h) }, look: look || { yaw: 0, pitch: 0.05 }, bones: g.bones, stick: g.stick, eye: [0, 0], face: [0, 0, 0.05, 0, 0, 0.2, 0], speed: 0 };
  };
  F.officialIn = function (i, x, z, h) { const s = new Float64Array(S.N), info = F.officialInfo(i), root = { p: [x, 0, z], f: R.ry(h) }; F.skateSpec({ speed: 0, ax: 0, az: 0, phase: 0, drive: 0, back: 0, stop: 0, cross: 0, crouch: -0.03, twist: 0, hand: 1, pump: 0, pitch: -0.1 }, s); return { key: 900 + i, x, z, h, size: info.size || 1, kind: 2, root, look: { yaw: 0, pitch: 0.05 }, bones: F.solve(s, root, { yaw: 0, pitch: 0.05 }, false), eye: [0, 0], face: [0, 0, 0.05, 0, 0, 0.2, 0], speed: 0 }; };
  /** Everybody in a row, with names. */
  F.lineUp = function (W) {
    const [A, B] = W.club.map(c => F.TEAMS[c]), out = []; const put = (q, name) => { q.name = name; out.push(q); };
    put(F.standIn(A.F[0][1], 0, -4.4, 0, 0.25), `${A.name} forward`); put(F.standIn(A.D[0][0], 0, -2.9, 0, -0.1, { face: [0, 0, 0.6, 0.8, 0, 0, 0.5] }), `${A.name} defence`); put(F.goalieIn(W.goalies[0], -1.2, 0, 0.1), `${A.name} goalie`); put(F.goalieIn(W.goalies[1], 0.8, 0, -0.1, 'butterfly'), `${B.name} goalie`);
    put(F.standIn(B.F[0][0], 1, 2.3, 0, -0.2, { look: { yaw: -0.8, pitch: 0.05 }, eye: [-0.4, 0] }), `${B.name} forward`); put(F.standIn(B.D[0][1], 1, 3.7, 0, 0.1), `${B.name} defence`); put(F.officialIn(0, 5.1, 0, -0.2), 'Referee'); return out;
  };
})(globalThis.FSH);
