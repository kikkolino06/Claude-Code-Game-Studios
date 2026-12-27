// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#include "FshShow.h"
#include "FshOpening.h"
#include "FshStudio.h"
#include <algorithm>

namespace fsh {

namespace {
double gap(const Person& a, const Person& b) { return hyp(a.x - b.x, a.z - b.z); }
bool isDown(const Person* p) { return p && !p->goalie && static_cast<const Skater*>(p)->down; }
const char* kSounds[] = { "stick", "pass", "boards", "skate", "whistle", "wrist", "pad", "puck", "slap", "body", "crash", "post", "glass", "glove", "net", "ice", "mask", "fall", "stop", "clap", "horn", "buzzer", "confetti", "hum", "cheer", "ooh", "aah" };
const char* kShouts[] = { "hey", "here", "yes", "yeah", "whoo", "go", "manon", "shoot", "wheel", "ohh", "ahh", "ow", "screen" };
}

Show::Show() : sound(mixer), ui(draw) {}
Show::~Show() = default;

bool Show::start() {
  std::string file; if (!supplies.read || !supplies.read("letters.txt", file) || !fonts.load(file)) { trouble = "The game's data folder (Content/Data) was not found."; return false; }
  const auto bytes = [&](const std::string& name) { std::string s; std::vector<uint8_t> v; if (supplies.read(name, s)) v.assign(s.begin(), s.end()); return v; };
  for (const char* n : kSounds) { Clip c; if (readWav(bytes(std::string("Sound/") + n + ".wav"), c)) sound.clips[n] = std::move(c); }
  for (const char* n : kShouts) for (int i = 0; i < 3; i++) { Clip c; const std::string id = n + std::to_string(i); if (readWav(bytes("Sound/" + id + ".wav"), c)) sound.clips[id] = std::move(c); }
  sound.speech.load(bytes("faces.bin")); wardrobe.born();
  if (fetch) { settings.load(fetch("settings")); wardrobe.load(fetch("wardrobe")); for (OwnLogo& l : wardrobe.logos) if (l.image.empty()) decodeQoi(fromText(fetch("logo-" + l.id)), l.image); }
  wardrobe.dress(); seedAt = 1 + settings.num("games") * 17; begin("watch", true);
  for (int i = 0; i < 900; i++) { W->step(kStep); W->fx.clear(); W->news.clear(); if (i > 300) { film.shoot(*W, kStep); marks.cut(film, kStep); } } // the lights go on over a game that is already going
  go("title"); return true;
}

// ---- one match -----------------------------------------------------------------------------------------------------
void Show::begin(const std::string& k, bool demo) {
  if (scene == "opening" && stagePlay) stagePlay->close(); stagePlay.reset(); fitting = Fitting(); kind = k; const bool two = k == "two"; const Settings& V = settings; MatchOptions o; o.clubs[0] = V.num("home"); o.clubs[1] = V.num("away");
  if (!demo && k != "watch") { if (two) o.users = { 0, 1 }; else { o.users = { V.num("side") }; o.goalies[V.num("side")] = V.num("goalie"); } }
  wardrobe.dress(); tune.difficulty = V.num("level"); o.minutes = demo ? 5 : V.real("minutes"); o.playoff = V.on("playoff"); o.seed = seedAt; o.shootoutOnly = k == "shootout"; o.injuries = V.on("injuries");
  W = std::make_unique<Match>(o); film = Film(); replay.reset(); wipe.reset(); big.reset(); over = 0; talk = Talk(); talk.r = Random(seedAt * 3 + 1); wasCut = -1; wasPeriod = 1; wasClose = -1; hud.clear();
  hall = Hall(); hall.name = kRinks[o.clubs[0] % 6]; film.shoot(*W, kStep); staged++; marks.fresh(1); for (GoalNet& n : goals) n.reset(); spray.clear(); picture.fade = 1; boardWas.clear();
  cams.cut = true; const std::string& c = V.text("camera"); cams.mode = two && (c == "chase" || c == "eyes") ? "side" : c;
  if (!demo) { seedAt += 17; settings.set("games", V.num("games") + 1); saveSettings(); }
}
void Show::lineUp(const MatchOptions& o) { W = std::make_unique<Match>(o); film = Film(); film.shoot(*W, kStep); replay.reset(); wipe.reset(); big.reset(); spray.clear(); staged++; }
void Show::go(const std::string& name) { scene = name; if (name == "studio") { ui.open("studio"); stagePlay = std::make_unique<Studio>(*this); picture.fade = 1; return; } if (name == "title") { info = ScreenInfo(); ui.open("title"); } else if (name == "play") ui.open(""); cams.cut = true; }
/** The evening starts outside: the city, the walk-out, the warm-up. Any key goes on to the face-off. */
void Show::evening(const std::string& k) { begin(k); scene = "opening"; back.clear(); ui.open(""); stagePlay = std::make_unique<Opening>(*this, seedAt); picture.fade = 1; }
void Show::dropPuck() { if (stagePlay) stagePlay->close(); stagePlay.reset(); picture.fade = 1; go("play"); if (kind != "watch") sound.organ(static_cast<int>(seedAt) % 4); }
void Show::start(const std::string& k, bool begun) { if (!begun) begin(k); go("play"); if (k != "watch") sound.organ(static_cast<int>(seedAt) % 4); }
void Show::openPage(const std::string& name, const std::string& title, const std::string& next) { back.push_back({ ui.page, scene }); info.kind = kind; info.title = title; info.next = next; info.engine = level; ui.open(name); }
void Show::leave() { // one screen back
  if (stagePlay && scene == "studio") { stagePlay->close(); back.clear(); begin("watch", true); go("title"); return; }
  std::string page; if (!back.empty()) { page = back.back().first; back.pop_back(); }
  if (page.empty()) { if (scene == "pause") resume(); else if (scene == "title") { back.clear(); ui.open("title"); } return; }
  ui.open(page);
}
void Show::pause() { if (scene != "play") return; scene = "pause"; back.clear(); info = ScreenInfo(); ui.open("pause"); }
void Show::resume() { scene = "play"; back.clear(); ui.open(""); }

/** Every button of every screen ends here. */
void Show::act(const Ui::Event& e) {
  if (stagePlay && stagePlay->act(e)) return; const std::string& a = e.act; const size_t c = a.find(':'); const std::string verb = a.substr(0, c), what = c == std::string::npos ? "" : a.substr(c + 1);
  if (verb == "pick") {
    if (e.way == 2) settings.set(what, std::to_string(std::round(e.value * 20) / 20).substr(0, 4)); else settings.pick(what, e.way ? e.way : 1); saveSettings();
    tune.volume = settings.real("sound"); tune.crowdVolume = settings.real("crowd"); tune.musicVolume = settings.real("music");
    if (what == "camera" && scene == "pause") { cams.mode = settings.text("camera"); cams.cut = true; } if ((what == "home" || what == "away") && scene == "title") begin("watch", true);
  } else if (verb == "go") { if (what == "studio") { back.clear(); go("studio"); } else if (what == "how" || what == "settings") openPage(what); else { kind = what; openPage("setup"); } }
  else if (a == "back") leave(); else if (verb == "start") { back.clear(); if (settings.on("opening") && what != "shootout") evening(what); else start(what, false); }
  else if (a == "resume") resume(); else if (a == "again") { back.clear(); start(kind, false); } else if (a == "quit") { back.clear(); begin("watch", true); go("title"); } else if (a == "next") { W->wait = false; W->next(); go("play"); }
  else if (a == "full") wantsFull = true; else if (a == "close") wantsOut = true;
}

// ---- one step ----------------------------------------------------------------------------------------------------------
void Show::step(double dt) {
  t += dt; std::set<std::string>& hit = controls.hit; const std::set<int>& pad = controls.padHit; if (hit.count("KeyM") && !ui.typing) quiet = !quiet;
  if (scene != "play") for (const auto& [b, code] : { std::pair<int, const char*>{ 12, "ArrowUp" }, { 13, "ArrowDown" }, { 14, "ArrowLeft" }, { 15, "ArrowRight" }, { 0, "Enter" }, { 1, "Escape" }, { 9, scene == "pause" ? "Escape" : "Enter" } }) if (pad.count(b)) hit.insert(code);
  if (scene == "opening" && stagePlay) { stagePlay->t += dt; stagePlay->step(dt); if (stagePlay->done || (stagePlay->t > 0.6 && ((!hit.empty() && !(hit.size() == 1 && hit.count("KeyM"))) || !pad.empty()))) dropPuck(); }
  else if (scene == "play") playStep(dt);
  else {
    if (ui.typing && stagePlay && (hit.count("Escape") || hit.count("Enter") || hit.count("NumpadEnter"))) stagePlay->act({ "word:done", 0, 0 });
    else if (scene == "studio" && stagePlay && !ui.typing && hit.count("KeyZ") && (controls.down.count("ControlLeft") || controls.down.count("ControlRight"))) stagePlay->act({ "undo", 0, 0 });
    else if (hit.count("Escape") || (scene == "pause" && hit.count("KeyP") && ui.page == "pause")) { if (scene == "pause" && ui.page == "pause") resume(); else if (ui.page != "title") leave(); }
    else if ((scene == "over" || scene == "rest") && hit.count("KeyR")) act({ "again", 0, 0 });
    else if (!ui.typing) for (const auto& [code, name] : { std::pair<const char*, const char*>{ "ArrowDown", "down" }, { "KeyS", "down" }, { "ArrowUp", "up" }, { "KeyW", "up" }, { "ArrowRight", "right" }, { "KeyD", "right" }, { "ArrowLeft", "left" }, { "KeyA", "left" }, { "Enter", "enter" }, { "NumpadEnter", "enter" }, { "Space", "enter" } }) if (hit.count(code)) { ui.key(name); break; }
    if (scene == "title") { W->wait = false; tick(dt); if (W->phase == Phase::Final && W->phaseT > 6) begin("watch", true); if (W->phase == Phase::Break) W->next(); }
    else if (scene == "over" || scene == "rest") { W->wait = true; tick(dt); } else if (scene == "studio" && stagePlay) { stagePlay->t += dt; stagePlay->step(dt); }
  }
  spray.update(dt); for (GoalNet& n : goals) n.update(dt); controls.after(dt);
  hall.cheer = maxd(0, hall.cheer - dt * 0.16); hall.groan = maxd(0, hall.groan - dt * 0.5); hall.show = maxd(0, hall.show - dt); for (double& l : hall.lamp) l = maxd(0, l - dt);
  sound.muted = quiet; sound.volumes(scene == "pause"); sound.update(W.get(), dt, scene == "play" && !replay); hall.hum = sound.hum; if (scene == "play" || scene == "rest" || scene == "over") hud.step(*W, dt);
}
/** The match moves on by one step, and everybody hears about it. */
void Show::tick(double dt) {
  W->step(dt); film.shoot(*W, dt); if (W->rules.period > wasPeriod) marks.fresh(0.6); wasPeriod = W->rules.period; // the ice is cleaned at every break
  marks.cut(film, dt); listen(dt);
}

void Show::playStep(double dt) {
  const std::set<std::string>& hit = controls.hit; const std::set<int>& pad = controls.padHit; Match& M = *W; const bool two = M.users.size() == 2;
  if (hit.count("KeyP") || hit.count("Escape") || pad.count(9)) return pause();
  if (hit.count("KeyV") || pad.count(11)) { do cams.next(); while (two && (cams.mode == "chase" || cams.mode == "eyes")); settings.set("camera", cams.mode); saveSettings(); hud.advice(cams.name(), 1.6); }
  if (wipe) { wipe->t -= dt; if (wipe->t <= 0) { const auto f = wipe->then; wipe.reset(); f(); } }
  if (replay) {
    replay->t += dt; Clipping& s = replay->shots[replay->k]; s.at -= dt * 60 * s.speed * tune.replaySpeed / 0.42; const bool skip = (replay->t > 0.4 && (hit.count("Enter") || hit.count("Space") || hit.count("Mouse0") || hit.count("KeyJ") || hit.count("KeyF"))) || pad.count(0);
    if (!wipe && (skip || s.at <= s.to)) swipe([this, skip] { if (skip || ++replay->k >= replay->shots.size()) endReplay(); cams.cut = true; });
    return;
  }
  const Ray ray = pointerRay(draw.W, draw.H); const int pads = static_cast<int>(controls.pads.size());
  for (size_t i = 0; i < M.users.size(); i++) {
    User& u = M.users[i]; Controls::Hands h; h.map = two ? (i ? &kKeysRight : &kKeysLeft) : &kKeysOne; h.pad = two ? (pads > 1 ? static_cast<int>(i) : i == 1 && pads == 1 ? 0 : -1) : pads ? 0 : -1; h.mouse = i == 0; h.ray = &ray; h.heading = cams.heading(); h.dir = M.dir(u.team); controls.fill(u, h);
  }
  tick(dt); const bool shows = settings.on("replays"); const Phase p = M.phase;
  // the flow of the evening
  if (p == Phase::Goal && !M.replayed) { M.wait = true; if (M.phaseT > (shows ? 3.4 : 4.4) && !wipe) { if (shows) swipe([this] { goalReplay(); }); else { M.replayed = true; M.wait = false; } } }
  else if (p == Phase::Dead && big && M.t - big->t < 4.5 && M.phaseT > 1.1 && shows && !wipe) { const Big b = *big; big.reset(); M.wait = true; swipe([this, b] { bigReplay(b); }); }
  else if (p == Phase::After && M.phaseT > 2.0 && M.shotOver && !M.shotOver->seen && shows && !wipe && M.shotOver->goal) { M.shotOver->seen = true; M.wait = true; swipe([this] { shotReplay(); }); }
  else if (p == Phase::Break) {
    M.wait = true; if (M.phaseT > 3.2) { const int n = M.rules.period; const bool so = M.rules.shootout.has_value(); scene = "rest"; back.clear(); info = ScreenInfo(); info.kind = kind; info.title = so ? "Shootout" : n >= 3 ? "All square" : n == 1 ? "First intermission" : "Second intermission"; info.next = so ? "To the shootout" : n >= 3 ? "Overtime" : n == 1 ? "Second period" : "Third period"; ui.open("rest"); cams.cut = true; sound.organ(n); }
  } else if (p == Phase::Final) {
    over += dt; M.wait = true; if (over > 5.5) { std::string s = M.winner == 0 || M.winner == 1 ? clubOf(M, M.winner).name + " win" : "Final"; if (M.rules.shootout) s += " in the shootout"; else if (M.rules.isOvertime()) s += " in overtime"; scene = "over"; back.clear(); info = ScreenInfo(); info.kind = kind; info.title = s; ui.open("over"); cams.cut = true; }
  } else if (!wipe) M.wait = false;
  if (M.shootLive || p == Phase::One) M.wait = false;
}

// ---- replays: the last nine seconds of film, slowed down ------------------------------------------------------------------
void Show::swipe(std::function<void()> then) { if (wipe) return; wipe = Wipe{ 0.30, std::move(then) }; wipeAge = 0; wipeTeam = W->goalNow ? W->goalNow->team : 0; }
Show::Clipping Show::clip(double ago, double from, double to, double speed, int angle) const {
  double a = mind(film.length() - 2, std::round(ago + from * 60)); const int c = film.ago(static_cast<int>(maxd(0, ago))).cut; while (a > ago && film.ago(static_cast<int>(a)).cut != c) a -= 4;
  return { a, maxd(1, std::round(ago - to * 60)), speed * tune.replaySpeed, angle };
}
void Show::goalReplay() {
  const Match::GoalNow& G = *W->goalNow; double at = W->t; for (const NewsPtr& n : W->log) if (n->kind == NewsKind::Goal) at = n->t; const double ago = std::round((W->t - at) * 60), z = std::fabs(G.z); const int close = talk.r.next() < 0.45 ? 3 : G.screen > 0.4 ? 3 : z > 0.4 ? 1 : 2;
  Replay r; r.side = G.side; r.who = G.who ? G.who->key : -1; r.shots = { clip(ago, 3.6, 0.5, 1.7, 0), clip(ago, 1.5, 0.45, 0.85, close) }; r.who_ = G.who && G.who->info ? std::to_string(G.who->info->number) + " " + shortName(*G.who->info) : ""; replay = r; hud.replay(true, r.who_); hud.dropLower(); cams.cut = true;
}
void Show::shotReplay() {
  const double ago = std::round((W->t - W->shotOver->t) * 60); Replay r; r.side = W->dir(W->shooter->team); r.who = W->shooter->key; r.shots = { clip(ago, 2.2, 0.4, 1.1, 1 + static_cast<int>(talk.r.next() * 3)) }; r.who_ = shortName(*W->shooter->info); replay = r; hud.replay(true, r.who_); cams.cut = true;
}
void Show::bigReplay(const Big& b) {
  const double ago = std::round((W->t - b.t) * 60); Replay r; r.side = sgnOr(b.x, 1); r.who = b.who; r.on = b.on; r.shots = { clip(ago, b.hit ? 1.4 : 1.05, 0.75, b.hit ? 0.9 : 0.8, b.hit ? -1 : talk.r.next() < 0.5 ? 5 : 4) }; r.who_ = b.text; replay = r; hud.replay(true, b.text); cams.cut = true;
}
void Show::endReplay() { replay.reset(); hud.replay(false); W->wait = false; W->replayed = true; if (W->phase == Phase::Goal) W->phaseT = 9; else if (W->phase == Phase::Dead) W->phaseT = maxd(W->phaseT, W->hold - 0.3); cams.cut = true; picture.fade = 1; }

// ---- what the building does about it ----------------------------------------------------------------------------------------
void Show::listen(double dt) {
  const bool on = scene == "play"; Match& M = *W;
  for (const Fx& e : M.fx) {
    if (on) sound.hear(e); const int end = e.x > 0 ? 1 : 0;
    switch (e.type) {
      case FxType::Spray: { const double l = orOne(hyp(e.vx, e.vz)); spray.snow(e.x, e.z, e.vx / l, e.vz / l, e.k * tune.snow); break; }
      case FxType::Slide: case FxType::Fall: for (int i = 0; i < 4; i++) spray.snow(e.x, e.z, std::sin(i * 1.7), std::cos(i * 1.7), 0.35 * tune.snow); break;
      case FxType::Mesh: goals[e.side > 0 ? 1 : 0].strike(e.x, e.y, e.z, 1); break;
      case FxType::Post: spray.chips(e.x, e.y > 0 ? e.y : 0.6, e.z, 9, 2.4, 0xffd8b0); hall.groan = 0.6; break;
      case FxType::Glass: case FxType::Boards: spray.chips(e.x, e.y > 0 ? e.y : 0.3, e.z, 4, 1.1); break;
      case FxType::Lamp: hall.lamp[e.side > 0 ? 1 : 0] = 4; break;
      case FxType::Hit: spray.snow(e.x, e.z, 0.7, 0.7, 0.5 * e.k); spray.snow(e.x, e.z, -0.7, -0.7, 0.5 * e.k); if (e.k > 0.45) cams.kick = maxd(cams.kick, 0.5 * e.k); if (e.k > 0.5) hall.cheer = maxd(hall.cheer, 0.35); break;
      case FxType::Stick: if (e.k > 0.5) spray.chips(e.x, 0.03, e.z, 3, 0.8); break;
      case FxType::Goal: if (e.team == 0) { hall.cheer = 1; hall.show = 5; const Kit& k = clubOf(M, 0).home; spray.confetti({ k.base, k.trim, 0xffffff }, M.rules.isOvertime() || M.rules.shootout ? 600 : 160); } else hall.groan = 1; cams.kick = 0.7; break;
      case FxType::Save: if (e.team == 0) hall.cheer = maxd(hall.cheer, 0.45 * e.k); break;
      default: break;
    }
    (void)end;
  }
  M.fx.clear();
  for (const NewsPtr& p : M.news) {
    if (!on) continue; const News& n = *p; hud.news(n, M);
    if (n.kind == NewsKind::Save && n.big && n.who) big = Big{ false, M.t, n.text, n.who->key, -1, n.who->x };
    else if ((n.kind == NewsKind::Head || n.text == "Big hit") && isDown(n.on)) { big = Big{ true, M.t, n.text, n.who ? n.who->key : -1, n.on->key, n.on->x }; sound.shout(n.on, "ow", 0.5); }
    const auto upper = [](std::string s) { for (char& c : s) if (c >= 'a' && c <= 'z') c = static_cast<char>(c - 32); return s; };
    if (n.kind == NewsKind::Goal) { if (n.team >= 0) { hall.message = { "GOAL", n.who && n.who->info ? std::to_string(n.who->info->number) + "  " + upper(n.who->info->last) : "", n.team, t + 6 }; talk.cheer = Talk::Cheer{ M.t + 0.5, n.team, 3 }; } if (n.who) sound.shout(n.who, "yeah", 0.8); }
    else if (n.kind == NewsKind::Penalty && n.team >= 0) hall.message = { "PENALTY", upper(n.text), n.team, t + 6 };
  }
  M.news.clear(); if (on) { chat(dt); advise(); }
}
/** Players talk: they call for the puck, warn a man about what is behind him, and make noise after a goal. */
void Show::chat(double dt) {
  Talk& c = talk; Match& M = *W; Skater* o = M.puck.owner;
  if (c.cheer && M.t > c.cheer->t) { std::vector<Skater*> l; for (Skater* p : M.skaters) if (p->team == c.cheer->team) l.push_back(p); if (!l.empty()) sound.shout(l[static_cast<size_t>(c.r.index(l.size()))], c.r.next() < 0.5 ? "whoo" : "yeah", 0.6); if (--c.cheer->n <= 0) c.cheer.reset(); else c.cheer->t = M.t + 0.5 + c.r.next() * 0.5; }
  if (M.phase != Phase::Play || !o || !o->info) return; c.next -= dt; c.warn -= dt;
  std::vector<Skater*> mates; for (Skater* p : M.skaters) if (p->team == o->team && p != o && !p->down && !p->leaving) mates.push_back(p);
  const auto room = [&](const Skater* q) { double d = 99; for (const Skater* p : M.skaters) if (p->team != o->team) d = mind(d, gap(*p, *q)); return d; };
  if (c.warn <= 0) for (const Threat& q : threats(M, *o)) if (!q.seen && q.t < 1.05) { Skater* m = nullptr; for (Skater* p : mates) if (gap(*p, *o) < 16 && (!m || gap(*p, *o) < gap(*m, *o))) m = p; if (m) { sound.shout(m, "manon", 0.75); c.warn = 2.6; } break; }
  if (c.next <= 0) {
    c.next = 1.6 + c.r.next() * 3; Skater* m = nullptr; for (Skater* q : mates) if (room(q) > 3.4 && gap(*q, *o) < 22) { m = q; break; } const Goalie* g = M.goalies[1 - o->team];
    if (g && g->screen > 0.5) sound.shout(g, "screen", 0.5); else if (m) { const char* l[] = { "hey", "here", "yes" }; sound.shout(m, l[c.r.index(3)], 0.5); } else if (room(o) > 5) sound.shout(mates.empty() ? o : mates[0], "wheel", 0.4);
  }
}
/** The first time something matters, say so. */
void Show::advise() {
  Match& M = *W; hud.pad = controls.device == "pad"; if (M.users.size() != 1 || !M.users[0].p || hud.busy()) return; const User& u = M.users[0]; const Skater* p = u.p; const Puck& k = M.puck;
  const auto B = [&](const char* a, const char* b) { return std::string("[") + (hud.pad ? b : a) + "]"; };
  if ((M.phase == Phase::Set || M.phase == Phase::Setup) && M.phaseT > 0.5 && (M.drawers[0] == p || M.drawers[1] == p)) { hud.teach("draw", "Face-off: press " + B("Space", "B") + " as the puck hits the ice", 3); return; }
  if (M.phase != Phase::Play) return; const std::string pass = "Point at a team-mate and press " + B("right button", "A") + ". Passes fly true to a man he looks at";
  if (k.owner == p) {
    bool unseen = false; for (const Threat& m : u.marks) unseen = unseen || (!m.seen && m.t < 1.4);
    if (unseen) { if (!hud.teach("head", "Red ring: somebody he has not seen. Hold " + B("Q", "LB") + " to lift his head", 3)) hud.teach("pass", pass, 2); }
    else if (k.x * M.dir(u.team) > 14) hud.teach("shoot", "Point at the net. Tap " + B("left button", "X") + " to snap it, hold it for more", 2); else hud.teach("pass", pass, 2);
  } else if (k.owner && k.owner->team != u.team && gap(*k.owner, *p) < 6) hud.teach("hit", B("Space", "B") + " puts a shoulder into him, best when he is not looking", 2);
  else if (p->legs < 0.3) hud.teach("legs", "His legs are gone. " + B("R", "Back") + " sends on a fresh line", 2);
}

// ---- the picture ----------------------------------------------------------------------------------------------------------------
Ray Show::pointerRay(double w, double h) const {
  const Shot& c = picture.cam; const Vec3 f = unit(c.at - c.p), r = unit(cross(f, c.up)), u = cross(r, f); const double k = std::tan(c.fov * kDeg / 2), x = (controls.x / maxd(1, w) * 2 - 1) * k * w / maxd(1, h), y = (1 - controls.y / maxd(1, h) * 2) * k;
  return { c.p, unit(f + r * x + u * y) };
}
uint32_t Show::ringColour(size_t i) const {
  const User& q = W->users[i]; const Kit& k = kitOf(*W, q.team); const uint32_t c = lum(k.trim) > lum(k.base) ? k.trim : k.base; return lum(c) >= 0.16 ? c : i && W->users[0].team != q.team ? 0xffb02e : 0x35b8ff;
}
void Show::compose(double alpha, double dt, double aspect) {
  Picture& P = picture; P.fade = maxd(0, P.fade - dt * 3.2); P.men.clear(); P.flat.clear(); P.air.clear(); P.hidden = 0; P.focus = P.blur = P.lens = 0; P.dim = 1; P.bars = P.city = false; P.gate = 0; figures.clear();
  if (stagePlay && (scene == "opening" || scene == "studio")) { stagePlay->draw(P, dt, aspect); if (settings.text("lens") == "off") P.bars = false; if (!P.city) spray.draw(P.air, P.cam.p, P.cam.at); return; }
  const Take *A, *B; double q; if (replay) { const Clipping& s = replay->shots[std::min(replay->k, replay->shots.size() - 1)]; const double n = maxd(1, s.at); const int i = static_cast<int>(std::floor(n)); A = &film.ago(i + 1); B = &film.ago(i); q = 1 - (n - i); } else { A = &film.last(); B = &film.now(); q = alpha; }
  const bool same = A->cut == B->cut; const auto mid = [&](double a, double b) { return same ? a + (b - a) * q : b; }; Match& M = *W;
  P.puck.seen = B->puck.hidden < 0.5f; P.puck.o = { mid(A->puck.x, B->puck.x), mid(A->puck.y, B->puck.y), mid(A->puck.z, B->puck.z) }; P.puck.ang = same ? A->puck.ang + wrap(B->puck.ang - A->puck.ang) * q : B->puck.ang; P.puck.tilt = mid(A->puck.tilt, B->puck.tilt);
  for (int i = 0; i < 2; i++) { P.nets[i].x = B->nets[i].pushX; P.nets[i].z = B->nets[i].pushZ; P.nets[i].a = B->nets[i].a; }
  std::vector<int> onIce; for (int i = 0; i < B->n; i++) { P.men.push_back(between(*A, *B, i, q)); onIce.push_back(P.men.back().key); } seated.draw(P.men, M, onIce, P.puck.o.x, P.puck.o.z, t);
  for (size_t i = 0; i < onIce.size(); i++) figures[P.men[i].key] = &P.men[i];
  std::vector<Bystander> spots; for (size_t i = 0; i < onIce.size(); i++) spots.push_back({ P.men[i].key, P.men[i].kind, P.men[i].x, P.men[i].z });
  if (!replay && M.cut != wasCut) { wasCut = M.cut; cams.cut = true; if (scene == "play") P.fade = 1; }
  const Vec3& puck = P.puck.o; bool halo = false; const auto keyOf = [](const Person* p) { return p ? p->key : -1; };
  const auto best = [&]() -> const Person* { if (M.winner < 0 || M.winner > 1) return nullptr; if (M.goalies[M.winner]) return M.goalies[M.winner]; for (const Skater* p : M.skaters) if (p->team == M.winner) return p; return nullptr; };
  if (replay) {
    const Clipping& s = replay->shots[std::min(replay->k, replay->shots.size() - 1)]; const Figure* w = find(replay->who);
    if (s.angle < 0) { if (const Figure* m = find(replay->on) ? find(replay->on) : w) { const rink::Spot i = rink::inside(m->x + 3.0, m->z + 3.4, 0.4); cams.go({ i.x, 1.5, i.z }, { m->x, 0.8, m->z }, 38, cams.cut ? 0 : 5, dt); cams.shot = true; cams.hide = 0; cams.focus = 0; } } else cams.replay(s.angle, replay->side, puck, w, dt); P.focus = cams.focus;
  } else if (scene == "title") { cams.tour(t, puck, spots, dt); P.focus = cams.focus; }
  else if (scene == "over" || scene == "rest") {
    const Figure* w = scene == "over" ? find(keyOf(best())) : nullptr; cams.hide = 0; if (w) { Cameras::Close c; c.back = 4.6; c.drift = 0.02; c.fov = 34; c.low = 0.35; c.men = &spots; cams.portrait(*w, dt, c); P.focus = cams.focus; } else cams.go({ std::sin(t * 0.05) * 14, 9, 22 }, { 0, 0.5, -2 }, 40, 1.5, dt);
  } else {
    const Figure* close = nullptr;
    if (M.phase == Phase::Goal && M.phaseT > 0.7 && M.goalNow) close = find(keyOf(M.goalNow->who)); else if (M.phase == Phase::Final && over > 0.8) close = find(keyOf(best()));
    else if (M.phase == Phase::After && M.phaseT > 0.9 && M.shooter && M.shotOver) { const Person* p = M.shooter; if (!M.shotOver->goal && M.goalies[1 - M.shooter->team]) p = M.goalies[1 - M.shooter->team]; close = find(keyOf(p)); } else if (M.phase == Phase::Dead && M.look && M.phaseT > 0.7) close = find(keyOf(M.look));
    if (close) { if (wasClose != close->key) cams.cut = true; Cameras::Close c; c.back = 3.3; c.drift = 0.05; c.men = &spots; cams.portrait(*close, dt, c); P.focus = cams.focus; }
    else {
      if (wasClose >= 0) cams.cut = true; const User* u = nullptr; for (const User& i : M.users) if (i.p && !i.automatic) { u = &i; break; }
      Cameras::Playing s; s.x = puck.x; s.z = puck.z; s.vx = M.puck.vx; s.wide = M.shootLive || M.phase == Phase::One || M.phase == Phase::Shot; s.dead = !M.live; s.attack = true; s.dir = M.users.empty() ? 1 : M.dir(M.users[0].team);
      if (u) { s.who = find(u->p->key); s.dir = M.dir(u->team); s.attack = M.puck.owner ? M.puck.owner->team == u->team : M.ai.poss == u->team; controls.pointer(draw.W, draw.H, s.pointer); } cams.play(s, dt); halo = true; P.hidden = cams.hide;
    }
    wasClose = close ? close->key : -1;
  }
  const std::string& L = settings.text("lens"); P.lens = L == "off" ? 0 : replay || scene == "title" || P.focus > 0 ? 1 : L == "always" ? tune.lens : 0; P.bars = replay && L != "off"; P.blur = P.focus > 0 ? (P.focus < 9 ? 6.5 : 3.4) : 0;
  P.cam = cams.show(dt); sound.ear = { cams.at.x, cams.at.z }; sound.flip = sgnOr(-(cams.at.z - cams.p.z), 1) * -1;
  if (scene == "play" && !replay && settings.on("guides") && wasClose < 0 && M.phase != Phase::Goal && M.phase != Phase::Final) { std::vector<uint32_t> c; for (size_t i = 0; i < M.users.size(); i++) c.push_back(ringColour(i)); guides.draw(P.flat, M, figures, c, dt, cams.hide != 0); }
  if (halo && P.puck.seen) puckHalo(P.flat, puck, P.cam.p, P.cam.fov); spray.draw(P.air, P.cam.p, P.cam.at);
}

/** Everything drawn flat over the picture. */
void Show::overlay(double dt) {
  const double w = draw.W, h = draw.H; const Picture& P = picture; if (P.bars) { const double b = maxd(0, (h - w / 2.39) / 2); draw.rect(0, 0, w, b, { 0, 0, 0 }); draw.rect(0, h - b, w, b, { 0, 0, 0 }); }
  if (P.fade > 0.01) draw.rect(0, 0, w, h, { 0, 0, 0, static_cast<float>(P.fade) });
  if (scene == "play" || scene == "rest") { Hud::Look l; l.play = scene == "play" && !replay && wasClose < 0; hud.draw(draw, *W, l); }
  wipeAge += dt; if (wipeAge < 0.72) drawWipe(draw, *W, wipeTeam, wipeAge / 0.72);
  if (!ui.page.empty() || stagePlay) { info.W = W.get(); ui.begin(); if (stagePlay) stagePlay->words(ui); if (!ui.page.empty() && !(stagePlay && scene == "studio")) drawScreen(ui, settings, info); ui.end(); }
}

void Show::frame(double dt, double width, double height) {
  if (!W) return; if (draw.atlas.full) draw.atlas.clear(); draw.W = width; draw.H = height;
  ui.pointer.moved = controls.moved; ui.pointer.x = controls.x; ui.pointer.y = controls.y; ui.pointer.hit = ui.pointer.hit || controls.wasHit("Mouse0"); ui.pointer.down = controls.down.count("Mouse0") > 0; ui.pointer.wheel = wheel; wheel = 0;
  acc += clampd(dt, 0, 0.25); int k = 0; while (acc >= kStep && k++ < 16) { step(kStep); acc -= kStep; } if (k >= 16) acc = 0;
  if (!typed.empty()) { if (stagePlay && ui.typing) stagePlay->type(typed); typed.clear(); }
  compose(clampd(acc / kStep, 0, 1), dt, width / maxd(1, height)); draw.begin(width, height); overlay(dt); ui.pointer.hit = false;
  const std::vector<Ui::Event> events = std::move(ui.events); ui.events.clear(); if (!events.empty() && ui.pointer.down) controls.release("Mouse0"); // the click that starts a match is not a shot
  for (const Ui::Event& e : events) act(e);
}

bool Show::boardChanged() {
  const Match& M = *W; std::string k = std::to_string(M.rules.period) + clockText(M.rules.clock) + std::to_string(M.rules.score[0]) + ":" + std::to_string(M.rules.score[1]) + " " + std::to_string(M.stats[0].shots) + ":" + std::to_string(M.stats[1].shots);
  if (hall.message.until > t) k += hall.message.text + std::to_string(static_cast<int>(t / 0.12)); if (k == boardWas || t - boardAt < 0.11) return false; boardWas = k; boardAt = t; return true;
}

} // namespace fsh
