// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#include "FshScreens.h"
#include <algorithm>
#include <sstream>

namespace fsh {

const char* const kRinks[6] = { "HARBOUR ICE HALL", "FOUNDRY GARDEN", "NORTHLIGHT ARENA", "ASHGROVE COLISEUM", "LANTERN PLACE", "DUSKMERE DOME" };
namespace {
const Colour INK = Colour::hex(0x0a1119), LINE = Colour::hex(0x2a3b4d), ICE = Colour::hex(0xeef4f7), DIM = Colour::hex(0xa9bac8), HOT = Colour::hex(0xffc531), WHITE{ 1, 1, 1 }, DARK = Colour::hex(0x1b2836), PANEL = Colour::hex(0x0c141d, .95), SOFT = Colour::hex(0x0a1119, .86);
std::string upper(std::string s) { for (char& c : s) c = static_cast<char>(std::toupper(static_cast<unsigned char>(c))); return s; }
std::string sentence(std::string s) { if (!s.empty()) s[0] = static_cast<char>(std::toupper(static_cast<unsigned char>(s[0]))); return s; }
std::string num(double v) { return std::to_string(static_cast<int>(std::lround(v))); }
using Options = std::vector<std::pair<std::string, std::string>>;
const std::map<std::string, Options>& choices() {
  static const Options loud = { { "0", "Off" }, { "0.2", "20%" }, { "0.4", "40%" }, { "0.6", "60%" }, { "0.8", "80%" }, { "1", "100%" } };
  static const std::map<std::string, Options> c = { { "side", { { "0", "Home" }, { "1", "Away" } } }, { "minutes", { { "2", "2 minutes" }, { "5", "5 minutes" }, { "10", "10 minutes" }, { "20", "20 minutes" } } }, { "level", { { "0", "Pond" }, { "1", "Club" }, { "2", "Pro" }, { "3", "Elite" } } },
    { "camera", { { "side", "Broadcast" }, { "end", "End to end" }, { "chase", "Over the shoulder" }, { "eyes", "Helmet" } } }, { "quality", { { "auto", "Automatic" }, { "low", "Low" }, { "medium", "Medium" }, { "high", "High" }, { "ultra", "Ultra" } } }, { "lens", { { "always", "Always" }, { "replays", "Replays and close-ups" }, { "off", "Off" } } }, { "sound", loud }, { "crowd", loud }, { "music", loud } }; return c;
}
} // namespace

// ---- settings --------------------------------------------------------------------------------------------------
Settings::Settings() : v({ { "home", "0" }, { "away", "1" }, { "side", "0" }, { "goalie", "0" }, { "minutes", "5" }, { "level", "1" }, { "playoff", "0" }, { "camera", "side" }, { "quality", "auto" }, { "lens", "always" }, { "guides", "1" }, { "injuries", "1" }, { "opening", "1" }, { "replays", "1" }, { "sound", "0.8" }, { "crowd", "0.8" }, { "music", "0.6" }, { "games", "0" } }) {}
int Settings::num(const std::string& k) const { return static_cast<int>(std::strtol(v.at(k).c_str(), nullptr, 10)); }
double Settings::real(const std::string& k) const { return std::strtod(v.at(k).c_str(), nullptr); }
void Settings::pick(const std::string& k, int d) {
  if (k == "home" || k == "away") { const int n = static_cast<int>(clubs().size()), o = num(k == "home" ? "away" : "home"); int c = num(k); do c = (c + d + n) % n; while (c == o); set(k, c); return; }
  if (k == "goalie") { set(k, 1 - num(k)); return; } const auto f = choices().find(k); if (f == choices().end()) { set(k, on(k) ? 0 : 1); return; }
  const Options& l = f->second; const int n = static_cast<int>(l.size()); int at = 0; for (int i = 0; i < n; i++) if (l[static_cast<size_t>(i)].first == v[k]) at = i; v[k] = l[static_cast<size_t>((at + d + n) % n)].first;
}
std::string Settings::say(const std::string& k) const { const auto f = choices().find(k); if (f == choices().end()) return on(k) ? "On" : "Off"; for (const auto& o : f->second) if (o.first == v.at(k)) return o.second; return f->second[0].second; }
std::string Settings::save() const { std::string o; for (const auto& [k, t] : v) o += k + ' ' + t + '\n'; return o; }
void Settings::load(const std::string& text) {
  std::istringstream in(text); std::string k, t; while (in >> k >> t) if (v.count(k)) v[k] = t; for (const auto& [n, l] : choices()) { bool known = false; for (const auto& o : l) known = known || o.first == v[n]; if (!known) v[n] = Settings().v[n]; }
  const int n = static_cast<int>(clubs().size()); set("home", std::clamp(num("home"), 0, n - 1)); set("away", std::clamp(num("away"), 0, n - 1)); set("goalie", std::clamp(num("goalie"), 0, 1)); if (num("home") == num("away")) set("away", (num("home") + 1) % n);
}

const Club& clubOf(const Match& W, int team) { return clubs()[static_cast<size_t>(W.club[team])]; }
const Kit& kitOf(const Match& W, int team) { return team ? clubOf(W, 1).away : clubOf(W, 0).home; }
Tones tonesOf(const Match& W, int team) { if (team < 0) return { DARK, WHITE }; const Kit& k = kitOf(W, team); return { Colour::hex(strong(k)), Colour::hex(lum(k.base) > 0.55 ? k.base : k.trim) }; }
void crestAt(Draw& d, const Club& c, const Kit& k, double x, double y, double size, double alpha) {
  uint64_t version = (static_cast<uint64_t>(k.base) << 40) ^ (static_cast<uint64_t>(k.trim) << 20) ^ k.line; if (c.crest.rfind("own:", 0) == 0) for (const OwnLogo& l : wardrobe.logos) if (c.crest.substr(4) == l.id) version ^= static_cast<uint64_t>(l.version) << 58;
  d.sprite("crest " + c.crest + std::to_string(version), version, x, y, size, size, [&](Painter& p) { const double s = std::lround(size); drawCrest(p, c.crest, k, s / 2, s / 2, s * .47); }, Colour(1, 1, 1, static_cast<float>(alpha)));
}

// ---- over the picture ----------------------------------------------------------------------------------------------
void Hud::clear() { toasts.clear(); lowT = tipT = 0; tagOn = false; tipId.clear(); }
void Hud::lower(int team, const std::string& big, const std::string& a, const std::string& b, double secs) { low = { team, big, a, b }; lowT = secs; lowAge = 0; }
void Hud::advice(const std::string& words, double secs) { tip = words; tipT = secs; tipAge = 0; tipId.clear(); }
bool Hud::teach(const std::string& id, const std::string& words, int most) { if (seen[id] >= most || tipT > 0) return false; seen[id]++; advice(words, 5.2); tipId = id; return true; }
void Hud::replay(bool on, const std::string& text) { tagOn = on; tag = text; if (on) lowT = 0; }
void Hud::news(const News& n, const Match& W) {
  const int T = n.team; const std::string who = n.who && n.who->info ? std::to_string(n.who->info->number) + " " + shortName(*n.who->info) : ""; const Colour c = tonesOf(W, T).main; const auto toast = [&](const std::string& big, const std::string& under, const Colour& col, bool strongOne) { toasts.push_back({ big, under, col, strongOne, strongOne ? 3.4 : 2.3 }); if (toasts.size() > 3) toasts.erase(toasts.begin()); };
  switch (n.kind) {
  case NewsKind::Goal: { std::string b; if (!n.assists.empty()) { b = "Assists: "; for (size_t i = 0; i < n.assists.size(); i++) b += (i ? ", " : "") + shortName(*n.assists[i]->info); } else if (n.how == "shootout" || n.how == "penalty shot") b = sentence(n.how); else b = "Unassisted" + (n.how.empty() || n.how == "even" ? "" : " · " + n.how); lower(T, "GOAL", who.empty() ? n.text : who, b, 6); break; }
  case NewsKind::Penalty: lower(T, std::to_string(n.minutes) + ":00", n.text, who.empty() ? n.bench ? "Bench penalty" : T >= 0 ? clubOf(W, T).name : "" : who, 4.4); break;
  case NewsKind::Injury: lower(T, "HURT", who, n.text, 4.6); break;
  case NewsKind::Call: lower(T, upper(n.text), "", "", 2.6); break;
  case NewsKind::Save: toast(n.text, who, c, n.big); break;
  case NewsKind::Head: toast(n.text, who, Colour::hex(0xb3261e), true); break;
  case NewsKind::Small: toast(n.text, who.empty() ? T >= 0 ? clubOf(W, T).name : "" : who, c, false); break;
  case NewsKind::Tip: advice(n.text, 2.6); break;
  default: break;
  }
}
void Hud::step(const Match& W, double dt) {
  if (lowT > 0) { lowT -= dt; lowAge += dt; } if (tipId == "draw" && W.phase == Phase::Play) tipT = mind(tipT, .01); if (tipT > 0) { tipT -= dt; tipAge += dt; } for (Toast& t : toasts) { t.t -= dt; t.age += dt; } std::erase_if(toasts, [](const Toast& t) { return t.t <= 0; });
}
void Hud::draw(Draw& d, const Match& W, const Look& look) {
  const double r = d.rem; const Rules& R = W.rules;
  { // the score
    double x = 1.8 * r; const double y = 1.5 * r, h = 3 * r; double wide = 0; for (int t = 0; t < 2; t++) wide += 2.8 * r + .75 * r + fonts.width("heavy", clubOf(W, t).id, 1.75 * r) + .7 * r + 2.6 * r; const std::string ck = R.shootout ? "Shootout" : clockText(R.clock); static const char* const PER[] = { "", "1ST", "2ND", "3RD", "OT" }; const double cw = maxd(6.6 * r, 1.6 * r + fonts.width("heavy", ck, 1.8 * r) + (R.shootout ? 0 : 2.6 * r)); d.shadow(x, y, wide + cw, h, .7 * r, .4);
    for (int t = 0; t < 2; t++) {
      const Tones c = tonesOf(W, t); const Club& T = clubOf(W, t); const double w = 3.55 * r + fonts.width("heavy", T.id, 1.75 * r) + .7 * r; d.rect(x, y, w + 2.6 * r, h, c.main); crestAt(d, T, kitOf(W, t), x + .4 * r, y + .1 * r, 2.8 * r); d.text("heavy", T.id, x + 3.55 * r, y + h / 2, 1.75 * r, WHITE);
      d.rect(x + w, y, 2.6 * r, h, Colour(0, 0, 0, .34f)); d.text("heavy", std::to_string(R.score[t]), x + w + 1.3 * r, y + h / 2, 2 * r, WHITE, Align::Centre); d.rect(x, y + h - .24 * r, w + 2.6 * r, .24 * r, c.second); x += w + 2.6 * r;
    }
    d.rect(x, y, cw, h, INK); if (R.shootout) d.text("heavy", ck, x + cw / 2, y + h / 2, 1.6 * r, ICE, Align::Centre); else { d.text("heavy", ck, x + .8 * r, y + h / 2, 1.8 * r, ICE); d.text("bold", PER[std::min(R.period, 4)], x + cw - .8 * r, y + h / 2, 1.1 * r, HOT, Align::Right); }
    // under it: shots, strength, what hangs in the air
    double sx = 1.8 * r; const double sy = y + h + .25 * r, sh = 1.62 * r; const auto strip = [&](const std::string& s, const Colour& back, const Colour& ink) { const double w = fonts.width("bold", s, 1.02 * r) + 1.4 * r; d.rect(sx, sy, w, sh, back); d.text("bold", s, sx + .7 * r, sy + sh / 2, 1.02 * r, ink); sx += w + .3 * r; }; const Colour warn = Colour::hex(0x17120a);
    strip("SHOTS " + std::to_string(W.stats[0].shots) + " - " + std::to_string(W.stats[1].shots), SOFT, ICE); const int adv = R.shootout ? 0 : R.strength(0) - R.strength(1);
    if (R.shootout) { for (int t = 0; t < 2; t++) { const std::string id = clubOf(W, t).id; const std::vector<bool>& s = R.shootout->shots[t]; const double w = 1.4 * r + fonts.width("bold", id, 1.02 * r) + .3 * r + static_cast<double>(s.size()) * .94 * r; d.rect(sx, sy, w, sh, DARK); double cx = sx + .7 * r + d.text("bold", id, sx + .7 * r, sy + sh / 2, 1.02 * r, WHITE) + .6 * r; for (const bool g : s) { d.disc(cx + .1 * r, sy + sh / 2, .36 * r, Colour::hex(g ? 0x41d07b : 0xff5b4f)); cx += .94 * r; } sx += w + .3 * r; } }
    else if (adv) { const int t = adv > 0 ? 0 : 1; const std::vector<PenaltyPtr> box = R.shortMen(1 - t); double left = box.empty() ? 0 : 1e9; for (const PenaltyPtr& q : box) left = mind(left, q->left); strip(clubOf(W, t).id + " " + std::to_string(R.strength(t)) + " ON " + std::to_string(R.strength(1 - t)) + "  " + clockText(left), tonesOf(W, t).main, WHITE); }
    else if (R.strength(0) < 5 && !R.isOvertime()) strip(std::to_string(R.strength(0)) + " ON " + std::to_string(R.strength(1)), DARK, WHITE);
    if (!R.pending.empty() && W.phase == Phase::Play) strip("DELAYED PENALTY " + clubOf(W, R.pending[0]->team).id, HOT, warn); else if (R.offside) strip("OFFSIDE IF TOUCHED", HOT, warn);
    if (!W.shootLive && !R.shootout) for (int t = 0; t < 2; t++) if (!W.goalies[t]) strip(clubOf(W, t).id + " NET EMPTY", HOT, warn);
  }
  if (look.play) for (size_t i = 0; i < W.users.size() && i < 2; i++) { // the man you play
    const User& u = W.users[i]; const Skater* p = u.p; if (u.automatic || !p || !p->info) continue; const bool has = W.puck.owner == p; const char* st = has && p->head.down ? "HEAD DOWN" : has && p->head.up ? "HEAD UP" : p->hurt ? "HURT" : has ? "ON THE PUCK" : nullptr; const bool bad = st && (std::string(st) == "HEAD DOWN" || std::string(st) == "HURT");
    const Slot at = p->info->pos; const char* const pos = at == Slot::C ? "CENTRE" : at == Slot::LW ? "LEFT WING" : at == Slot::RW ? "RIGHT WING" : at == Slot::LD ? "LEFT DEFENCE" : at == Slot::RD ? "RIGHT DEFENCE" : ""; const std::string no = std::to_string(p->info->number), name = shortName(*p->info);
    const double nw = fonts.width("slant", no, 2.7 * r) + 1.5 * r, w = maxd(15 * r, nw + 1.8 * r + fonts.width("bold", name, 1.35 * r)), h = 3.9 * r, x = i ? d.W - 1.8 * r - w : 1.8 * r, y = d.H - 1.6 * r - h; d.rect(x, y, w, h, Colour::hex(0x0a1119, .84)); d.rect(x, y, nw, h, Colour(1, 1, 1, .09f)); d.text("slant", no, x + nw / 2, y + h / 2, 2.7 * r, WHITE, Align::Centre);
    d.text("bold", name, x + nw + .8 * r, y + 1.1 * r, 1.35 * r, ICE); d.text("bold", st ? st : pos, x + nw + .8 * r, y + 2.3 * r, .98 * r, bad ? Colour::hex(0xff8a7f) : DIM); const double lw = w - nw - 1.8 * r; d.rect(x + nw + .8 * r, y + 3.08 * r, lw, .36 * r, Colour(1, 1, 1, .16f)); d.rect(x + nw + .8 * r, y + 3.08 * r, lw * sat(p->legs), .36 * r, ICE);
  }
  if (lowT > 0) { // what was called, who scored
    const double k = 1 - std::pow(1 - sat(lowAge / .32), 3), out = sat(lowT / .2); d.alpha = k * out; d.dy = (1 - k) * 1.2 * r; const bool longOne = low.big.size() > 9; const double bs = (longOne ? 1.9 : 2.9) * r, bw = fonts.width("slant", low.big, bs) + 2.6 * r, h = 3.9 * r; const bool more = !low.a.empty() || !low.b.empty(); const double mw = more ? maxd(11 * r, maxd(fonts.width("heavy", low.a, 1.7 * r), fonts.width("text", low.b, 1.12 * r))) + 2.6 * r : 0, cw = low.team >= 0 ? 5 * r : 0, w = cw + bw + mw, x = (d.W - w) / 2, y = d.H - 3.4 * r - h - .85 * r; const Tones c = tonesOf(W, low.team);
    d.shadow(x + cw, y, bw + mw, h, .8 * r, .45); d.rect(x + cw, y, bw, h, c.main); d.text("slant", low.big, x + cw + bw / 2, y + h / 2 - .1 * r, bs, WHITE, Align::Centre); d.rect(x + cw, y + h - .28 * r, bw, .28 * r, c.second); if (more) { d.rect(x + cw + bw, y, mw, h, INK); d.text("heavy", low.a, x + cw + bw + 1.1 * r, y + (low.b.empty() ? h / 2 : 1.35 * r), 1.7 * r, ICE); d.text("text", low.b, x + cw + bw + 1.1 * r, y + 2.8 * r, 1.12 * r, DIM); }
    if (low.team >= 0) crestAt(d, clubOf(W, low.team), kitOf(W, low.team), x, y + h / 2 - 2.8 * r, 5.6 * r); d.alpha = 1; d.dy = 0;
  }
  { double y = 1.5 * r; for (const Toast& t : toasts) { const double k = 1 - std::pow(1 - sat(t.age / .22), 2), s = (t.strong ? 1.4 : 1.1) * r, h = s * 1.3 + .44 * r * (t.strong ? 1.27 : 1), bw = fonts.width(t.strong ? "heavy" : "bold", t.big, s) + 1.6 * r, sw = t.under.empty() ? 0 : fonts.width("text", t.under, s) + 1.6 * r; d.alpha = k * sat(t.t / .3); d.dx = (1 - k) * 2 * r; const double x = d.W - 1.8 * r - bw - sw; d.rect(x, y, bw, h, t.c); d.text(t.strong ? "heavy" : "bold", t.big, x + .8 * r, y + h / 2, s, WHITE); if (sw > 0) { d.rect(x + bw, y, sw, h, SOFT); d.text("text", t.under, x + bw + .8 * r, y + h / 2, s, ICE); } y += h + .35 * r; } d.alpha = 1; d.dx = 0; }
  if (tipT > 0 && !tagOn) { const double k = 1 - std::pow(1 - sat(tipAge / .25), 2), s = 1.35 * r; d.words(tip, 0, 0, 1e9, s, ICE, 1.3, false); const double w = d.widest; d.alpha = k * sat(tipT / .2); d.dy = (1 - k) * 1.2 * r; const double h = 2.8 * r, x = (d.W - w - 2.4 * r) / 2, y = d.H - 9.6 * r - h; d.rect(x, y, w + 2.4 * r, h, Colour::hex(0x0a1119, .9)); d.words(tip, x + 1.2 * r, y + (h - s * 1.3) / 2, 1e9, s, ICE); d.alpha = 1; d.dy = 0; }
  if (tagOn) { const double w = fonts.width("slant", "REPLAY", 1.7 * r) + 2 * r, h = 2.7 * r, y = d.H - 1.6 * r - h, x = 1.8 * r; d.rect(x, y, w, h, ICE); d.text("slant", "REPLAY", x + w / 2, y + h / 2, 1.7 * r, INK, Align::Centre); if (!tag.empty()) { const double q = fonts.width("bold", tag, 1.35 * r) + 2 * r; d.rect(x + w, y, q, h, INK); d.text("bold", tag, x + w + r, y + h / 2, 1.35 * r, ICE); } }
}
double drawNumbers(Draw& d, const Match& W, double x, double y, double w) {
  const double r = d.rem; const TeamStats* s = W.stats; const double T = maxd(1, s[0].attack + s[1].attack); const auto pct = [&](int i) { return s[i].passes ? std::round(100.0 * s[i].passOk / s[i].passes) : 0; }; const double y0 = y;
  const struct { const char* n; double a, b; } rows[] = { { "Shots", static_cast<double>(s[0].shots), static_cast<double>(s[1].shots) }, { "Hits", static_cast<double>(s[0].hits), static_cast<double>(s[1].hits) }, { "Face-offs won", static_cast<double>(s[0].fow), static_cast<double>(s[1].fow) }, { "Blocked shots", static_cast<double>(s[0].blocks), static_cast<double>(s[1].blocks) }, { "Passes completed %", pct(0), pct(1) }, { "Attack time %", std::round(100 * s[0].attack / T), std::round(100 * s[1].attack / T) }, { "Penalty minutes", static_cast<double>(s[0].pim), static_cast<double>(s[1].pim) }, { "Power-play goals", static_cast<double>(s[0].ppg), static_cast<double>(s[1].ppg) }, { "Passes to a man he looked at", static_cast<double>(s[0].looks), static_cast<double>(s[1].looks) }, { "Blind-side hits", static_cast<double>(s[0].blind), static_cast<double>(s[1].blind) } };
  for (const auto& q : rows) { const double m = maxd(1, q.a + q.b), bx = x + 3.4 * r, bw = w - 6.8 * r; d.text("heavy", num(q.a), x, y + r, 1.25 * r, ICE); d.text("heavy", num(q.b), x + w, y + r, 1.25 * r, ICE, Align::Right); d.text("text", q.n, x + w / 2, y + .75 * r, 1.08 * r, ICE, Align::Centre); d.rect(bx, y + 1.55 * r, bw, .22 * r, Colour::hex(0x7a8ea0)); d.rect(bx, y + 1.55 * r, bw * q.a / m, .22 * r, HOT); y += 2 * r; }
  return y - y0;
}
double drawGoals(Draw& d, const Match& W, double x, double y, double w, double most) {
  const double r = d.rem, y0 = y; static const char* const PER[] = { "", "1st", "2nd", "3rd", "OT" }; d.text("bold", "Goals", x, y + .7 * r, 1.35 * r, ICE); y += 1.9 * r; std::vector<const News*> l, hurt; for (const NewsPtr& n : W.log) { if (n->kind == NewsKind::Goal) l.push_back(n.get()); if (n->kind == NewsKind::Injury && n->out && n->who) hurt.push_back(n.get()); }
  if (l.empty()) { d.text("text", "None yet.", x, y + .7 * r, 1.12 * r, DIM); y += 1.9 * r; } const size_t can = static_cast<size_t>(maxd(3, (most - 1.9 * r - (hurt.empty() ? 0 : 5 * r)) / (1.85 * r))), from = l.size() > can ? l.size() - can : 0;
  for (size_t i = from; i < l.size(); i++) { const News& n = *l[i]; double cx = x; cx += d.text("text", n.how == "shootout" ? "Shootout" : std::string(PER[std::clamp(n.period, 1, 4)]) + " " + clockText(n.clock), cx, y + .8 * r, 1.12 * r, DIM) + .5 * r; cx += d.text("bold", clubOf(W, n.team).id, cx, y + .8 * r, 1.12 * r, ICE) + .5 * r; if (n.who) cx += d.text("text", shortName(*n.who->info), cx, y + .8 * r, 1.12 * r, ICE) + .4 * r;
    if (!n.assists.empty()) { std::string a = "("; for (size_t k = 0; k < n.assists.size(); k++) a += (k ? ", " : "") + shortName(*n.assists[k]->info); d.fit("text", a + ")", cx, y + .8 * r, 1.12 * r, x + w - cx, DIM); } d.rect(x, y + 1.75 * r, w, maxd(1, .05 * r), LINE); y += 1.85 * r; }
  if (!hurt.empty()) { y += .6 * r; d.text("bold", "Hurt", x, y + .7 * r, 1.35 * r, ICE); y += 1.9 * r; for (size_t i = hurt.size() > 3 ? hurt.size() - 3 : 0; i < hurt.size(); i++) { const News& n = *hurt[i]; double cx = x + d.text("bold", clubOf(W, n.team).id, x, y + .8 * r, 1.12 * r, ICE) + .5 * r; cx += d.text("text", shortName(*n.who->info), cx, y + .8 * r, 1.12 * r, ICE) + .4 * r; d.fit("text", n.text, cx, y + .8 * r, 1.12 * r, x + w - cx, DIM); d.rect(x, y + 1.75 * r, w, maxd(1, .05 * r), LINE); y += 1.85 * r; } }
  return y - y0;
}

// ---- buttons ------------------------------------------------------------------------------------------------------------
void Ui::begin() { spots.clear(); typing = false; if (!pointer.down) held.clear(); if (pointer.moved || pointer.hit) for (const Spot& s : known) if (pointer.x >= s.x && pointer.x < s.x + s.w && pointer.y >= s.y && pointer.y < s.y + s.h) at = s.act; if (pointer.hit) for (const Spot& s : known) if (pointer.x >= s.x && pointer.x < s.x + s.w && pointer.y >= s.y && pointer.y < s.y + s.h) { events.push_back({ s.act, 0, 0 }); held = s.act; break; } }
void Ui::end() {
  known = spots; bool there = false; for (const Spot& s : known) there = there || s.act == at; if (!there && !known.empty()) { at = known[0].act; for (const Spot& s : known) if (s.first) at = s.act; } scroll = clampd(scroll - pointer.wheel * 3 * d.rem, 0, scrollMost); pointer.moved = pointer.hit = false; pointer.wheel = 0;
}
bool Ui::spot(const std::string& act, double x, double y, double w, double h, bool pick, bool first) { spots.push_back({ act, x, y, w, h, pick, first }); return at == act || (at.empty() && first); }
bool Ui::key(const std::string& k) {
  const Spot* b = nullptr; for (const Spot& s : known) if (s.act == at) b = &s; if (!b) return false; if (k == "enter") { events.push_back({ b->act, b->pick ? 1 : 0, 0 }); return true; }
  const double x = k == "left" ? -1 : k == "right" ? 1 : 0, y = k == "up" ? -1 : k == "down" ? 1 : 0; if (x == 0 && y == 0) return false; if (x != 0 && b->pick) { events.push_back({ b->act, static_cast<int>(x), 0 }); return true; }
  const Spot* best = nullptr; double bv = 1e9; for (const Spot& s : known) { if (&s == b) continue; const double px = s.x + s.w / 2 - b->x - b->w / 2, py = s.y + s.h / 2 - b->y - b->h / 2, f = px * x + py * y, o = mind(std::fabs(px), std::fabs(s.x - b->x)) * std::fabs(y) + std::fabs(py * x); if (f > 4 && f + o * 2.2 < bv) { bv = f + o * 2.2; best = &s; } } if (best) { at = best->act; if (best->y < 0) scroll += best->y - 4 * d.rem; if (best->y + best->h > d.H - 5 * d.rem) scroll += best->y + best->h - d.H + 7 * d.rem; scroll = clampd(scroll, 0, scrollMost); } return true;
}
void Ui::button(const std::string& act, const std::string& text, double& x, double y, bool hot, bool first) { const double r = d.rem, w = fonts.width("bold", text, 1.4 * r) + 2.8 * r, h = 2.9 * r; const bool on = spot(act, x, y, w, h, false, first); d.rect(x, y, w, h, hot ? HOT : Colour::hex(0x22323f)); if (on) d.frame(x, y, w, h, .2 * r, ICE); d.text("bold", text, x + 1.4 * r, y + h / 2, 1.4 * r, hot ? Colour::hex(0x171207) : ICE); x += w + .8 * r; }
void Ui::line(const std::string& act, const std::string& text, double x, double y, double w, bool first) { const double r = d.rem, h = 2.8 * r; if (w <= 0) w = fonts.width("bold", text, 1.85 * r) + 1.7 * r; const bool on = spot(act, x, y, w, h, false, first); if (on) d.rect(x, y, w, h, ICE); d.text("bold", text, x + .6 * r, y + h / 2, 1.85 * r, on ? INK : ICE); }
void Ui::row(const std::string& act, const std::string& name, const std::string& note, const std::string& value, double x, double y, double w) {
  const double r = d.rem, h = 3.1 * r; const bool on = spot(act, x, y, w, h, true); const Colour ink = on ? INK : ICE, soft = on ? Colour::hex(0x40566a) : DIM; if (on) d.rect(x, y, w, h, ICE); const double vw = fonts.width("bold", value, 1.25 * r) + 2.6 * r; d.text("text", name, x + .8 * r, y + (note.empty() ? h / 2 : 1.05 * r), 1.25 * r, ink); if (!note.empty()) d.fit("text", note, x + .8 * r, y + 2.2 * r, r, w - vw - 1.4 * r, soft);
  d.text("bold", value, x + w - 1.9 * r, y + h / 2, 1.25 * r, ink, Align::Right); d.text("bold", "\xE2\x80\xBA", x + w - 1.1 * r, y + h / 2, 1.25 * r, soft, Align::Centre); d.text("bold", "\xE2\x80\xB9", x + w - vw + .1 * r, y + h / 2, 1.25 * r, soft, Align::Centre); if (!on) d.rect(x, y + h - maxd(1, .05 * r), w, maxd(1, .05 * r), LINE);
}
double Ui::drag(const std::string& act, double x, double y, double w, double h, double value) {
  const double r = d.rem; const bool on = spot(act, x, y, w, h, true); if (held == act && pointer.down) { value = sat((pointer.x - x - .5 * r) / (w - r)); events.push_back({ act, 2, value }); } const double k = x + .5 * r + (w - r) * sat(value); d.round(x, y + h / 2 - .16 * r, w, .32 * r, .16 * r, Colour::hex(0x3b4f62)); d.round(x, y + h / 2 - .16 * r, k - x, .32 * r, .16 * r, ICE); d.disc(k, y + h / 2, (on ? .62 : .5) * r, ICE); return value;
}

// ---- the pages -------------------------------------------------------------------------------------------------------------
namespace {
double mark(Draw& d, double x, double y, double k = 1) { const double r = d.rem * k; d.text("slant", "FULL STRENGTH", x + .4 * r, y + 1.1 * r, 3.1 * r, ICE, Align::Left, -.045 * r); d.text("slant", "HOCKEY", x, y + 5.75 * r, 8.8 * r, ICE, Align::Left, -.13 * r); return 8.9 * r; }
struct Box { double x, y, w, h; };
Box panel(Draw& d, double wide, double high) { const double r = d.rem, w = mind(wide * r, d.W * .94), h = mind(high * r, d.H * .96); d.rect(0, 0, d.W, d.H, Colour::hex(0x04080d, .55)); const Box b{ (d.W - w) / 2, (d.H - h) / 2, w, h }; d.shadow(b.x, b.y, w, h, 1.4 * r, .4); d.rect(b.x, b.y, w, h, PANEL); return { b.x + 2.3 * r, b.y + 1.9 * r, w - 4.6 * r, h - 3.7 * r }; }
double title(Draw& d, const Box& b, const std::string& s) { d.text("slant", s, b.x, b.y + 1.2 * d.rem, 2.7 * d.rem, ICE); return b.y + 3.8 * d.rem; }
void finalScore(Draw& d, const Match& W, double x, double y, double w) {
  const double r = d.rem, c = x + w / 2; const std::string a = std::to_string(W.rules.score[0]), b = std::to_string(W.rules.score[1]); d.text("heavy", a, c - 1.7 * r, y + 2.7 * r, 5 * r, ICE, Align::Right); d.text("text", "-", c, y + 2.7 * r, 5 * r, DIM, Align::Centre); d.text("heavy", b, c + 1.7 * r, y + 2.7 * r, 5 * r, ICE);
  for (int t = 0; t < 2; t++) { const Club& T = clubOf(W, t); const double sx = t ? x + w - 5.4 * r : x, tx = t ? sx - r : sx + 6.4 * r; const Align al = t ? Align::Right : Align::Left; crestAt(d, T, kitOf(W, t), sx, y, 5.4 * r); d.text("text", T.city, tx, y + 1.5 * r, 1.15 * r, DIM, al); d.fit("heavy", T.name, tx, y + 3.4 * r, 2 * r, w / 2 - 13.5 * r, ICE, al); }
}
void titlePage(Ui& ui) {
  Draw& d = ui.d; const double r = d.rem, x = d.W * .07; const Colour a = Colour::hex(0x04080d, .86), b = Colour::hex(0x04080d, .62), n = Colour::hex(0x04080d, 0); d.shade(0, 0, d.W * .32, d.H, a, b, b, a); d.shade(d.W * .32, 0, d.W * .30, d.H, b, n, n, b);
  double y = (d.H - 5 * r - 35 * r) / 2; y += mark(d, x, y) + 1.5 * r; d.text("text", "Where he looks is what he can do.", x + .5 * r, y, 1.5 * r, ICE); y += 3 * r; const std::pair<const char*, const char*> l[] = { { "go:setup", "Play a match" }, { "go:two", "Two players, one computer" }, { "go:shootout", "Shootout" }, { "go:watch", "Watch a match" }, { "go:studio", "Mask studio and club" }, { "go:how", "How to play" }, { "go:settings", "Settings" }, { "close", "Leave the game" } }; for (const auto& [act, t] : l) { ui.line(act, t, x, y, 0, std::string(act) == "go:setup"); y += 2.8 * r; }
  const double fh = 3 * r, fy = d.H - fh; d.rect(0, fy, d.W, fh, Colour::hex(0x04080d, .8)); double cx = x; const auto k = [&](const char* s) { cx += d.key(s, cx, fy + fh / 2, 1.14 * r) + .2 * r; }; const auto t = [&](const char* s) { cx += .25 * r + d.text("text", s, cx + .25 * r, fy + fh / 2, 1.14 * r, ICE) + 1.6 * r; }; for (const char* q : { "W", "A", "S", "D" }) k(q); t("skate"); t("mouse aims"); t("left button shoots"); t("right button passes"); k("Q"); t("lift your head"); k("P"); t("pause"); k("M"); t("mute");
}
void setupPage(Ui& ui, const Settings& S, const ScreenInfo& o) {
  Draw& d = ui.d; const double r = d.rem; const bool play = o.kind == "setup" || o.kind == "shootout"; int rows = 0; if (play) rows += 3; if (o.kind != "shootout") rows += 3; rows += 1; const int lines = (rows + 1) / 2; const Box b = panel(d, 66, 24 + lines * 3.28); double y = title(d, b, o.kind == "two" ? "Two players" : o.kind == "shootout" ? "Shootout" : o.kind == "watch" ? "Watch a match" : "Set up the match"); const double cw = (b.w - 4.4 * r) / 2, ch = 11.2 * r;
  for (int t = 0; t < 2; t++) {
    const Club& T = clubs()[static_cast<size_t>(S.num(t ? "away" : "home"))]; const Kit& k = t ? T.away : T.home; const double x = t ? b.x + b.w - cw : b.x; const bool on = ui.spot(t ? "pick:away" : "pick:home", x, y, cw, ch, true); d.rect(x, y, cw, ch, Colour::hex(strong(k))); d.rect(x, y + ch - .34 * r, cw, .34 * r, Colour::hex(k.trim)); if (on) d.frame(x - .18 * r, y - .18 * r, cw + .36 * r, ch + .36 * r, .22 * r, ICE); crestAt(d, T, k, x + 1.2 * r, y + 1.1 * r, 9 * r);
    const double tx = x + 11.4 * r, tw = cw - 12.6 * r; d.text("text", t ? "Away" : "Home", tx, y + 1.3 * r, 1.05 * r, WHITE); d.text("text", T.city, tx, y + 2.7 * r, 1.2 * r, WHITE); d.text("text", "\xE2\x80\xB9", tx, y + 4.5 * r, 1.95 * r, WHITE.fade(.75)); const double nw = d.fit("heavy", T.name, tx + 1.2 * r, y + 4.5 * r, 1.95 * r, tw - 2.4 * r, WHITE); d.text("text", "\xE2\x80\xBA", tx + mind(nw, tw - 2.4 * r) + 1.9 * r, y + 4.5 * r, 1.95 * r, WHITE.fade(.75));
    double my = y + 6.5 * r; const std::pair<const char*, double> m[] = { { "Attack", T.attack }, { "Defence", T.defence }, { "Goal", T.goal } }; for (const auto& [n, v] : m) { d.text("text", n, tx, my, 1.02 * r, WHITE); d.rect(tx + 5 * r, my - .2 * r, tw - 5 * r, .4 * r, Colour(0, 0, 0, .35f)); d.rect(tx + 5 * r, my - .2 * r, (tw - 5 * r) * sat(v), .4 * r, WHITE); my += 1.35 * r; }
  }
  d.text("text", "at", b.x + b.w / 2, y + ch / 2, 1.6 * r, DIM, Align::Centre); y += ch + 1.4 * r; int i = 0; const double rw = (b.w - 1.6 * r) / 2; const auto row = [&](const std::string& k, const std::string& n, const std::string& note, const std::string& value) { ui.row("pick:" + k, n, note, value, b.x + (i % 2) * (rw + 1.6 * r), y + (i / 2) * 3.28 * r, rw); i++; };
  if (play) { row("side", "You play for", "", S.say("side")); const PlayerInfo& g = clubs()[static_cast<size_t>(S.num(S.num("side") ? "away" : "home"))].G[S.num("goalie")]; row("goalie", "Your goalie", g.acrobat ? "Acrobat: long splits, dives and second efforts" : "Quiet: square, early and hard to move", std::to_string(g.number) + " " + shortName(g)); row("level", "Opponent", "", S.say("level")); }
  if (o.kind != "shootout") { row("minutes", "Period length", "", S.say("minutes")); row("playoff", "Playoff overtime", S.on("playoff") ? "Five skaters a side until somebody scores" : "Three on three, then a shootout", S.say("playoff")); row("injuries", "Injuries", "", S.say("injuries")); } row("camera", "Camera", o.kind == "two" ? "Shared by both of you" : "V changes it while you play", S.say("camera"));
  double fx = b.x; y += lines * 3.28 * r + 1.3 * r; ui.button("start:" + o.kind, "Drop the puck", fx, y, true, true); ui.button("back", "Back", fx, y);
}
void settingsPage(Ui& ui, const Settings& S, const ScreenInfo& o) {
  Draw& d = ui.d; const double r = d.rem; const Box b = panel(d, 46, 44); double y = title(d, b, "Settings"); const auto row = [&](const std::string& k, const char* n, const std::string& note = "") { ui.row("pick:" + k, n, note, S.say(k), b.x, y, b.w); y += 3.28 * r; };
  row("quality", "Picture quality", o.engine.empty() ? "" : "Now: " + o.engine); row("lens", "Wide-screen lens", "Long lights, oval blur, black bars in replays"); row("camera", "Camera"); row("guides", "Marks on the ice", "Your ring, where your man looks, who is coming"); row("opening", "Opening", "The city, the walk-out and the warm-up before a match"); row("replays", "Replays"); row("injuries", "Injuries", "From the next match on"); row("sound", "Volume"); row("crowd", "Crowd"); row("music", "Organ"); y += .8 * r; double x = b.x; ui.button("back", "Done", x, y, true, true); ui.button("full", "Full screen", x, y);
}
void howPage(Ui& ui) {
  Draw& d = ui.d; const double r = d.rem; const Box b = panel(d, 72, 47); double y = title(d, b, "How to play"); const double w = (b.w - 2.6 * r) / 2, y0 = y, s = 1.14 * r; const auto h = [&](const char* t) { d.text("bold", t, b.x, y + .7 * r, 1.35 * r, ICE); y += 1.9 * r; }; const auto p = [&](const char* t) { y += d.words(t, b.x, y, w, s, ICE) + .6 * r; };
  h("His head decides"); p("Your man looks where you point. The bright wedge on the ice is what he sees."); p("*Passes* to a team-mate he is looking at go tape to tape. Blind ones wander."); p("*Hits* he saw coming he can lean into. Hits he never saw put him down, and can hurt him."); p("*Fancy hands* pull his eyes down to the puck. [Q] lifts his head and looks for the man nobody warned you about."); p("*Goalies* need to see the puck too: a body in front makes them late."); y += .4 * r;
  h("Two on one computer"); p("Left hand side: [W] [A] [S] [D] skate, [F] shoot, [G] pass, [Space] check, [E] lift, [T] block, [Q] head up, [Left Shift] hustle."); p("Right hand side: arrows skate, [K] shoot, [L] pass, [;] check, [O] lift, [I] block, [U] head up, [Right Shift] hustle. Gamepads work for either.");
  static const char* const K[][2] = { { "W A S D", "Skate" }, { "Mouse", "Look and aim; on the net it picks the corner" }, { "Left button", "Tap: snap shot. Hold: wrist shot. Keep holding: slap shot. No puck: poke, or one-time a pass on its way" }, { "Right button", "Pass. Hold to lift it over a stick. No puck: change skater" }, { "Space", "Shoulder check. With the puck: shield it" }, { "Q", "Head up: look around, brace, see who is coming" }, { "Left Shift", "Skate hard; costs legs" }, { "E", "Lift his stick. With the puck: saucer pass" }, { "F", "Go down to block. With the puck: clear or dump it in" }, { "C", "Skate backwards, or stop" }, { "R", "Line change" }, { "G", "Pull the goalie, or send him back" }, { "V", "Camera" }, { "P, Esc", "Pause" }, { "M", "Mute" } };
  double ky = y0; const double kx = b.x + w + 2.6 * r, kw = 6.6 * r; for (const auto& q : K) { d.text("bold", q[0], kx, ky + .3 * r + s * .62, 1.12 * r, HOT); const double t = d.words(q[1], kx + kw, ky + .26 * r, w - kw, 1.1 * r, ICE, 1.2); ky += t + .56 * r; d.rect(kx, ky, w, maxd(1, .05 * r), LINE); } double x = b.x; ui.button("back", "Got it", x, b.y + b.h - 2.9 * r, true, true);
}
void restPage(Ui& ui, const ScreenInfo& o, bool over) {
  Draw& d = ui.d; const Match& W = *o.W; const double r = d.rem; const Box b = panel(d, 66, over ? 46 : 40); double y = title(d, b, o.title); finalScore(d, W, b.x, y, b.w); y += 6.4 * r;
  if (over) { const std::vector<Person*> st = const_cast<Match&>(W).stars(); const double w = (b.w - 1.4 * r) / 3; static const char* const N[] = { "First star", "Second star", "Third star" }; for (size_t i = 0; i < st.size() && i < 3; i++) { const Person& p = *st[i]; const double x = b.x + static_cast<double>(i) * (w + .7 * r); d.rect(x, y, w, 5 * r, tonesOf(W, p.team).main); d.text("text", N[i], x + .9 * r, y + r, r, WHITE); d.fit("heavy", std::to_string(p.info->number) + " " + shortName(*p.info), x + .9 * r, y + 2.45 * r, 1.55 * r, w - 1.8 * r, WHITE); d.text("text", p.goalie ? std::to_string(p.stats.saves) + " saves on " + std::to_string(p.stats.shots) : std::to_string(p.stats.g) + " G   " + std::to_string(p.stats.a) + " A   " + std::to_string(p.stats.sog) + " shots", x + .9 * r, y + 4 * r, 1.05 * r, WHITE); } y += 6 * r; }
  const double lw = b.w * .53, h = drawNumbers(d, W, b.x, y, lw); drawGoals(d, W, b.x + lw + 2.2 * r, y, b.w - lw - 2.2 * r, h); double x = b.x; const double fy = b.y + b.h - 2.9 * r; if (over) { ui.button("again", "Play again", x, fy, true, true); ui.button("quit", "Main menu", x, fy); } else ui.button("next", o.next, x, fy, true, true);
}
} // namespace
void drawScreen(Ui& ui, const Settings& S, const ScreenInfo& o) {
  Draw& d = ui.d; const double r = d.rem;
  if (ui.page == "title") titlePage(ui); else if (ui.page == "setup") setupPage(ui, S, o); else if (ui.page == "settings") settingsPage(ui, S, o); else if (ui.page == "how") howPage(ui); else if (ui.page == "rest") restPage(ui, o, false); else if (ui.page == "over") restPage(ui, o, true);
  else if (ui.page == "pause") { const Box b = panel(d, 26, 22.5); double y = title(d, b, "Time out"); const std::pair<const char*, const char*> l[] = { { "resume", "Play on" }, { "go:how", "How to play" }, { "go:settings", "Settings" }, { "again", "Start over" }, { "quit", "Leave the match" } }; for (const auto& [a, t] : l) { ui.line(a, t, b.x, y, b.w, std::string(a) == "resume"); y += 2.85 * r; } }
}
void drawWipe(Draw& d, const Match& W, int team, double k) {
  if (k <= 0 || k >= 1) return; const Tones c = tonesOf(W, team); const double q = k < .5 ? 2.6 * k * k : 1 - 1.4 * (1 - k) * (1 - k), s = q * 3.3 * d.W, sl = d.H * .3; d.lean(s - 1.22 * d.W - sl / 2, -.1 * d.H, .78 * d.W, 1.2 * d.H, sl, c.second); d.lean(s - 1.15 * d.W - sl / 2, -.1 * d.H, .70 * d.W, 1.2 * d.H, sl, c.main); d.lean(s - .30 * d.W - sl / 2, -.1 * d.H, .06 * d.W, 1.2 * d.H, sl, WHITE);
  const double a = k < .34 ? sat((k - .18) / .16) : 1 - sat((k - .48) / .14), z = 17 * d.rem; if (a > 0) crestAt(d, clubOf(W, team), kitOf(W, team), (d.W - z) / 2, (d.H - z) / 2, z, a);
}

} // namespace fsh
