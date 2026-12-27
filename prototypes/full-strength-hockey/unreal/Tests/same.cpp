// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
// The C++ half of the comparison with the browser game. The same evening, the same numbers in the
// same order as same.js; same.sh builds this, runs both and compares every step.
#include "../Source/FullStrengthHockey/Core/FshFilm.h"
#include <cinttypes>
#include <cstdio>
#include <cstdlib>
#include <cstring>

using namespace fsh;

static uint32_t h1, h2;
static bool dump = false;
static void begin() { h1 = 0x811c9dc5u; h2 = 0x1b873593u; }
static void put(const std::string& name, double v) {
  if (v == 0) v = 0; // no negative zero
  if (v != v) v = 0;
  uint64_t u; std::memcpy(&u, &v, 8); const uint32_t lo = static_cast<uint32_t>(u), hi = static_cast<uint32_t>(u >> 32);
  h1 = (h1 ^ lo) * 16777619u; h2 = (h2 ^ hi) * 16777619u; h1 += h2 >> 7;
  if (dump) std::printf("%s %.9g %08x%08x\n", name.c_str(), v, hi, lo);
}
static void words(const std::string& name, const std::string& s) { uint32_t h = 0x811c9dc5u; for (const char c : s) h = (h ^ static_cast<unsigned char>(c)) * 16777619u; put(name, h); }
static std::string total() { char b[20]; std::snprintf(b, sizeof b, "%08x%08x", h1, h2); return b; }
static std::string S(const char* a, int i, const char* b = "") { return a + std::to_string(i) + b; }

static void skater(const Skater& p, const std::string& n) {
  const auto q = [&](const char* k, double v) { put(dump ? n + "." + k : std::string(), v); };
  q("key", p.key); q("slot", static_cast<int>(p.slot));
  q("x", p.x); q("z", p.z); q("vx", p.vx); q("vz", p.vz); q("h", p.h); q("ax", p.ax); q("az", p.az); q("legs", p.legs); q("shift", p.shift); q("stagger", p.stagger); q("noGrab", p.noGrab); q("noAct", p.noAct); q("immune", p.immune); q("checking", p.checking); q("brace", p.brace); q("hitCool", p.hitCool);
  q("bs", p.bs); q("bf", p.bf); q("by", p.by); q("vs", p.vs); q("vf", p.vf); q("vy", p.vy); q("bx", p.bx); q("bz", p.bz); q("ts", p.ts); q("tf", p.tf); q("ty", p.ty); q("deke", p.deke); q("dekeF", p.dekeF); q("protect", p.protect); q("one", p.one); q("hold", p.hold);
  q("drive", p.drive); q("back", p.back); q("stop", p.stop); q("cross", p.cross); q("twist", p.twist); q("pump", p.pump); q("crouch", p.crouch); q("pitch", p.pitch); q("phase", p.phase); q("cheer", p.cheer); q("scan", p.scan); q("thinkAt", p.thinkAt); q("entering", p.entering);
  q("head.yaw", p.head.yaw); q("head.pitch", p.head.pitch); q("head.up", p.head.up); q("head.down", p.head.down);
  q("wish.x", p.wish.x); q("wish.z", p.wish.z); q("wish.hustle", p.wish.hustle); q("wish.brake", p.wish.brake);
  q("face", p.face.value_or(-99)); q("guard", p.guard ? p.guard->x : -99);
  q("job", p.job ? 1 : 0); if (p.job) { q("job.x", p.job->x); q("job.z", p.job->z); }
  const ActionPtr& a = p.act; q("act", a ? static_cast<int>(a->kind) + 1 : 0); if (a) { q("act.t", a->t); if (a->kind == Action::Shot) { q("act.kind", static_cast<int>(a->shot)); q("act.load", a->load); q("act.aim", a->aim.z); q("act.phase", static_cast<int>(a->phase)); } }
  q("down", p.down ? 1 : 0); if (p.down) { const Down& d = *p.down; q("down.t", d.t); q("down.k", d.k); q("down.stay", d.stay); q("down.up", d.up); q("down.twist", d.twist); q("down.rise", d.rise); q("down.dir", d.dir); q("down.hurt", d.hurt); q("down.pose", static_cast<int>(d.pose)); }
  q("leaving", p.leaving ? p.leaving->x : -99); q("hurt", p.hurt ? p.hurt->severity : 0); q("toi", p.stats.toi); q("pm", p.stats.pm); q("sog", p.stats.sog); q("hits", p.stats.hits); q("blk", p.stats.blk);
}

static void state(Match& W, Film* film) {
  const Puck& k = W.puck; const Rules& R = W.rules;
  put("phase", static_cast<int>(W.phase)); put("phaseT", W.phaseT); put("t", W.t); put("tick", W.tick); put("cut", W.cut); put("live", W.live); put("shootLive", W.shootLive); put("poss", W.ai.poss); put("since", W.ai.since); put("hold", W.phase == Phase::Dead ? W.hold : 0);
  put("puck.x", k.x); put("puck.y", k.y); put("puck.z", k.z); put("puck.vx", k.vx); put("puck.vy", k.vy); put("puck.vz", k.vz); put("puck.spin", k.spin); put("puck.ang", k.ang); put("puck.free", k.free); put("puck.still", k.still); put("puck.wobble", k.wobble); put("puck.inNet", k.inNet); put("puck.out", k.out); put("puck.counted", k.counted);
  put("puck.owner", k.owner ? k.owner->key : -1); put("puck.held", k.held ? k.held->key : -1); put("puck.shot", k.shot ? k.shot->by->key : -1); put("puck.pass", k.pass ? k.pass->by->key : -1); put("puck.hand", k.hand ? k.hand->z : -99);
  put("touch", W.lastTouch ? W.lastTouch->key : -1);
  put("men", static_cast<double>(W.skaters.size())); for (size_t i = 0; i < W.skaters.size(); i++) skater(*W.skaters[i], S("s", static_cast<int>(i)));
  for (int i = 0; i < 2; i++) {
    const Goalie* g = W.goalies[i]; const auto q = [&](const std::string& a, double v) { put(dump ? S("g", i, ".") + a : std::string(), v); }; q("in", g ? 1 : 0); if (!g) continue;
    q("key", g->key); q("state", g->state); q("move", static_cast<int>(g->move)); q("x", g->x); q("z", g->z); q("vx", g->vx); q("vz", g->vz); q("h", g->h); q("t", g->t); q("until", g->until); q("screen", g->screen); q("hold", g->hold); q("held", g->held); q("bumped", g->bumped); q("pulled", g->pulled);
    q("head.yaw", g->head.yaw); q("head.pitch", g->head.pitch); for (int j = 0; j < spec::N; j++) q(dump ? S("s", j) : "", g->s[static_cast<size_t>(j)]); for (int j = 0; j < spec::N; j++) q(dump ? S("v", j) : "", g->v[static_cast<size_t>(j)]);
    q("read", g->read ? (g->read->has ? 1 : -50) : -99); q("aim", g->aim ? g->aim->z : -99);
    q("stats.shots", g->stats.shots); q("stats.saves", g->stats.saves); q("stats.ga", g->stats.ga); q("stats.big", g->stats.big);
  }
  for (const auto& o : W.officials) { const auto q = [&](const char* a, double v) { put(dump ? S("o", o->idx, ".") + a : std::string(), v); }; q("x", o->x); q("z", o->z); q("vx", o->vx); q("vz", o->vz); q("h", o->h); q("side", o->side); q("head.yaw", o->head.yaw); q("sig", o->sign ? static_cast<int>(o->sign->name) : 0); q("sig.k", o->sign ? o->sign->k : 0); }
  for (int i = 0; i < 2; i++) { const Net& n = W.nets[i]; put(S("net", i, ".off"), n.off); put(S("net", i, ".a"), n.a); put(S("net", i, ".shake"), n.shake); put(S("net", i, ".push"), n.pushX); }
  put("period", R.period); put("clock", R.clock); put("score0", R.score[0]); put("score1", R.score[1]); put("time", R.time); put("pending", static_cast<double>(R.pending.size())); put("offside", R.offside ? R.offside->team + 1 : 0); put("icing", R.icing ? R.icing->team + 1 : 0); put("noChange", R.noChange);
  for (int t = 0; t < 2; t++) {
    put(S("box", t), static_cast<double>(R.boxes[t].size())); for (const PenaltyPtr& p : R.boxes[t]) put("left", p->left); put(S("zone", t), R.inZone[t]); const TeamStats& s = W.stats[t];
    const std::pair<const char*, double> all[] = { { ".shots", s.shots }, { ".hits", s.hits }, { ".blocks", s.blocks }, { ".takeaways", s.takeaways }, { ".giveaways", s.giveaways }, { ".pim", s.pim }, { ".ppg", s.ppg }, { ".pp", s.pp }, { ".fow", s.fow }, { ".passes", s.passes }, { ".passOk", s.passOk }, { ".attack", s.attack }, { ".looks", s.looks }, { ".blind", s.blind }, { ".hurt", s.hurt } };
    for (const auto& a : all) put(S("stats", t, a.first), a.second);
  }
  put("users", static_cast<double>(W.users.size())); for (size_t i = 0; i < W.users.size(); i++) { put(S("u", static_cast<int>(i)), W.users[i].p ? W.users[i].p->key : -1); put(S("u", static_cast<int>(i), ".idle"), W.users[i].idle); }
  put("fx", static_cast<double>(W.fx.size())); for (const Fx& e : W.fx) { put("fx.type", static_cast<int>(e.type)); put("fx.x", e.x); put("fx.z", e.z); }
  put("news", static_cast<double>(W.news.size())); for (const NewsPtr& n : W.news) { words("news " + n->text, n->text); put("news.team", n->team); }
  if (film) {
    const Take& f = film->shoot(W, kStep); put("film.n", f.n);
    for (int i = 0; i < f.n; i++) for (int j = 0; j < film::N; j++) put(dump ? S("film", i, ".") + std::to_string(j) : std::string(), f.men[static_cast<size_t>(i)].data[static_cast<size_t>(j)]);
    const float p[8] = { f.puck.x, f.puck.y, f.puck.z, f.puck.ang, f.puck.tilt, f.puck.hidden, f.puck.speed, 0 }; const float n[8] = { f.nets[0].pushX, f.nets[0].pushZ, f.nets[0].a, f.nets[0].shake, f.nets[1].pushX, f.nets[1].pushZ, f.nets[1].a, f.nets[1].shake };
    for (int i = 0; i < 8; i++) { put(S("film.puck", i), p[i]); put(S("film.net", i), n[i]); }
    for (int i = 0; i < f.n; i++) {
      const Figure b = between(film->last(), f, i, 0.37); put(S("between", i, ".x"), b.x); put(S("between", i, ".h"), b.h); for (const double v : b.face) put("between.face", v);
      for (const Vec3& v : b.bones.o) for (int j = 0; j < 3; j++) put("between.bone", v[j]);
      for (const Frame& v : b.bones.f) for (const Vec3& a : { v.x, v.y, v.z }) for (int j = 0; j < 3; j++) put("between.turn", a[j]);
      if (b.hasStick) for (int j = 0; j < 3; j++) put("between.stick", b.stick.o[j]);
    }
  }
}

/** Somebody at the keys: every few steps he presses something else. */
struct Script {
  Random r; int next = 0; Input i;
  explicit Script(double seed) : r(seed) {}
  void play(User& u, int tick) {
    if (tick >= next) {
      next = tick + 3 + r.index(30); i = Input();
      const double a = r.next() * 6.28, m = r.next() < 0.2 ? 0 : 1; i.x = fsin(a) * m; i.z = fcos(a) * m;
      const std::pair<bool Input::*, double> keys[] = { { &Input::hustle, 0.5 }, { &Input::back, 0.15 }, { &Input::shoot, 0.3 }, { &Input::pass, 0.25 }, { &Input::check, 0.2 }, { &Input::lift, 0.08 }, { &Input::drop, 0.05 }, { &Input::look, 0.25 }, { &Input::change, 0.02 }, { &Input::pull, 0.004 } };
      for (const auto& k : keys) i.*k.first = r.next() < k.second;
      i.moved = r.next() < 0.5; const double w = r.next();
      if (w < 0.4) { i.hasAim = true; i.aimX = -28 + r.next() * 56; i.aimZ = -12 + r.next() * 24; } else if (w < 0.6) { i.hasNet = true; i.netZ = -1.5 + r.next() * 3; i.netY = r.next() * 1.4; }
      if (r.next() < 0.02) next = tick + 700; // he walks away for a while
      if (next > tick + 600) i = Input();
    }
    u.in = i;
  }
};

static void man(const std::string& n, const PlayerInfo& p) {
  const auto q = [&](const char* k, double v) { put(n + "." + k, v); }; const Attributes& a = p.a;
  q("num", p.number); words(n + ".name " + p.first + " " + p.last, p.first + p.last); q("pos", static_cast<int>(p.pos)); q("hand", p.hand); q("weight", p.weight); q("size", p.size); q("face", p.face); q("letter", p.letter); q("acrobat", p.acrobat);
  q("speed", a.speed); q("accel", a.accel); q("edges", a.edges); q("hands", a.hands); q("shot", a.shot); q("acc", a.acc); q("pass", a.pass); q("stick", a.stick); q("strength", a.strength); q("balance", a.balance); q("stamina", a.stamina); q("sense", a.sense); q("draw", a.draw); q("aggr", a.aggr); q("disc", a.disc);
  q("angle", a.angle); q("rebound", a.rebound); q("agility", a.agility); q("reflex", a.reflex); q("glove", a.glove); q("puck", a.puck);
}
static void bones(const std::string& n, const Spec& s, bool goalie) {
  for (size_t i = 0; i < s.size(); i++) put(n + ".s" + std::to_string(i), s[i]);
  const Placed root{ { 0, 0, 0 }, rotY(0.7) }; const Bones b = solve(s, &root, { 0.3, 0.2, 0 }, goalie);
  for (int i = 0; i < kBones; i++) for (int j = 0; j < 3; j++) put(n + ".p" + std::to_string(i) + std::to_string(j), b.o[static_cast<size_t>(i)][j]);
  for (int i = 0; i < kBones; i++) for (int j = 0; j < 9; j++) { const Frame& f = b.f[static_cast<size_t>(i)]; put(n + ".f" + std::to_string(i) + std::to_string(j), (j < 3 ? f.x : j < 6 ? f.y : f.z)[j % 3]); }
}

int main(int argc, char** argv) {
  const std::string mode = argc > 1 ? argv[1] : "";
  if (mode == "match" && argc > 7) {
    const std::string flags = argv[6]; const auto has = [&](char c) { return flags.find(c) != std::string::npos; };
    for (char c = '0'; c < '4'; c++) if (has(c)) setTuning("difficulty", c - '0');
    if (has('h')) tune.injuryRate = 40; // far past what the menu allows
    MatchOptions o; o.seed = std::atof(argv[2]); o.clubs[0] = std::atoi(argv[3]); o.clubs[1] = std::atoi(argv[4]); o.minutes = std::atof(argv[5]); o.playoff = has('p'); o.shootoutOnly = has('s'); o.injuries = !has('i');
    if (has('U')) o.users = { 0, 1 }; else if (has('u')) o.users = { 0 };
    const int steps = std::atoi(argv[7]), at = argc > 8 ? std::atoi(argv[8]) : -1;
    Match W(o); std::unique_ptr<Film> film = has('f') ? std::make_unique<Film>() : nullptr; std::vector<Script> hands; for (size_t i = 0; i < o.users.size(); i++) hands.emplace_back(o.seed * 31 + static_cast<double>(i));
    W.fx.clear(); int n = 0;
    for (; n < steps;) {
      for (size_t i = 0; i < W.users.size(); i++) hands[i].play(W.users[i], n);
      if (W.phase == Phase::Break) W.next();
      W.step(kStep);
      if (at >= 0 && n < at) { W.fx.clear(); W.news.clear(); if (film) film->shoot(W, kStep); n++; continue; }
      dump = at >= 0; begin(); state(W, film.get());
      if (dump) return 0;
      std::puts(total().c_str()); W.fx.clear(); W.news.clear(); n++;
      if (W.done && W.phase == Phase::Final && W.phaseT > 4) break;
    }
    const Rules& R = W.rules; std::string stars; for (const Person* p : W.stars()) stars += " " + std::to_string(p->key);
    std::printf("end %d steps, score %d-%d, period %d, shots %d-%d, penalties %d-%d, hurt %d-%d, stars%s\n", n, R.score[0], R.score[1], R.period, W.stats[0].shots, W.stats[1].shots, W.stats[0].pim, W.stats[1].pim, W.stats[0].hurt, W.stats[1].hurt, stars.c_str());
  } else if (mode == "clubs") {
    dump = true; int i = 0;
    for (const Club& c : clubs()) {
      words(std::string("club ") + c.city + " " + c.name, std::string(c.city) + c.name); const std::string n = "club" + std::to_string(i++);
      put(n + ".attack", c.attack); put(n + ".defence", c.defence); put(n + ".goal", c.goal); put(n + ".rate", c.rate); put(n + ".press", c.press);
      int j = 0; for (const PlayerInfo* p : c.all()) man(n + "." + std::to_string(j++), *p);
    }
    for (int k = 0; k < 4; k++) man("official" + std::to_string(k), officialInfo(k));
  } else if (mode == "poses") {
    dump = true;
    static const char* const moves[] = { "stance", "tall", "portrait", "relaxed", "butterfly", "tight", "fiveHole", "smother", "chest", "kickL", "kickR", "postL", "postR", "paddle", "poke", "cover", "splitL", "splitR", "diveL", "diveR", "stackL", "stackR", "reachR", "reachL", "sprawl", "kneel", "play" };
    for (int i = 0; i < 27; i++) bones(moves[i], savePose(static_cast<Move>(i)), true);
    const SetPoses& P = setPoses(); bones("belly", P.belly, false); bones("back", P.back, false); bones("side", P.side, false); bones("kneel", P.kneel, false); bones("fours", P.fours, false); bones("block", P.block, false); bones("sit", P.sit, false); bones("cheer", P.cheer, false); bones("stand", P.stand, false);
    static const char* const signs[] = { "none", "arm", "offside", "icing", "washout", "goal", "whistle", "trip", "hook", "hold", "slash", "interference", "highstick", "rough", "board", "charge", "crosscheck", "delay", "head", "tooMany", "penaltyShot", "catch", "drop" };
    for (int i = 0; i < 24; i++) {
      Random r(i + 5); SkateState v; v.speed = r.next() * 9; v.ax = r.range(-5, 5); v.az = r.range(-5, 5); v.phase = r.next(); v.drive = r.next(); v.back = r.next(); v.stop = r.next(); v.cross = r.range(-1, 1); v.crouch = r.range(-0.05, 0.2); v.twist = r.range(-0.5, 0.5); v.hand = i % 2 ? 1 : -1; v.pump = r.next(); v.pitch = r.range(-0.1, 0.4);
      Spec s{}; skateSpec(v, s); bones("skate" + std::to_string(i), s, false);
      for (int g = 1; g < 23; g++) { Spec q = s; const double t = r.next() * 2, k = r.next(); signalPose(q, static_cast<Signal>(g), t, k); for (size_t j = 0; j < q.size(); j++) put(signs[g] + std::to_string(i) + "." + std::to_string(j), q[j]); }
    }
  } else { std::puts("same match <seed> <home> <away> <minutes> <flags> <steps> [dump this step] | clubs | poses"); return 1; }
  return 0;
}
