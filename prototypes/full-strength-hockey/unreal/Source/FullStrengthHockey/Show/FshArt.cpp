// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#include "FshArt.h"
#include <algorithm>
#include <cstring>
#include <sstream>
#include <thread>

namespace fsh {

Wardrobe wardrobe;
Supplies supplies;
const std::vector<Choice> kLetters = { { "slant", "Slanted" }, { "heavy", "Broadcast" }, { "block", "Varsity" }, { "serif", "Old style" }, { "script", "Script" }, { "mono", "Stencil" } };
const std::vector<Choice> kWires = { { "bars", "Straight bars" }, { "cat", "Cat eye" } };
const std::vector<Choice> kPads = { { "bands", "Bands" }, { "blade", "Blade" }, { "sweep", "Long stripes" }, { "plain", "Plain" } };
const std::vector<Finish> kFinishes = { { "gloss", "Gloss", 0.16, 0, 0 }, { "satin", "Satin", 0.40, 0, 0 }, { "matte", "Matt", 0.74, 0, 0 }, { "flake", "Metal flake", 0.20, 0.25, 1 }, { "chrome", "Chrome", 0.07, 1, 0 }, { "pearl", "Pearl", 0.20, 0.15, 0.35 } };
const Finish& finishOf(const std::string& key) { for (const Finish& f : kFinishes) if (key == f.key) return f; return kFinishes[0]; }

namespace {
/** From sRGB to light, and back. */
double toLight(double v) { return v <= 0.04045 ? v / 12.92 : std::pow((v + 0.055) / 1.055, 2.4); }
double fromLight(double v) { return v <= 0.0031308 ? v * 12.92 : 1.055 * std::pow(v, 1 / 2.4) - 0.055; }
struct Light { double r, g, b; };
Light light(uint32_t c) { return { toLight((c >> 16 & 255) / 255.0), toLight((c >> 8 & 255) / 255.0), toLight((c & 255) / 255.0) }; }
uint8_t byteFrom(double v) { return static_cast<uint8_t>(clampd(v, 0, 1) * 255 + 0.5); }
const uint8_t* fastBack() { static const std::vector<uint8_t> t = [] { std::vector<uint8_t> v(4097); for (size_t i = 0; i < v.size(); i++) v[i] = byteFrom(fromLight(static_cast<double>(i) / 4096)); return v; }(); return t.data(); }
uint8_t back(double v) { return fastBack()[static_cast<int>(clampd(v, 0, 1) * 4096 + 0.5)]; }
std::string upper(std::string s) { for (char& c : s) c = static_cast<char>(std::toupper(static_cast<unsigned char>(c))); return s; }
void fitText(Painter& p, const std::string& font, const std::string& s, double x, double y, double size, const Colour& c, double most) { const double w = fonts.width(font, s, size); p.text(font, s, x, y, w > most ? size * most / w : size, c, Align::Centre); }
} // namespace

void parallelRows(int n, const std::function<void(int, int)>& f) {
  const int many = std::clamp(static_cast<int>(std::thread::hardware_concurrency()) - 1, 1, 8); std::vector<std::thread> t;
  for (int i = 1; i < many; i++) t.emplace_back([&f, n, i, many] { f(n * i / many, n * (i + 1) / many); });
  f(0, n / many); for (std::thread& q : t) q.join();
}

// ---- QOI: https://qoiformat.org ---------------------------------------------------------------------------------
bool decodeQoi(const std::string& s, Image& out) {
  const auto* d = reinterpret_cast<const uint8_t*>(s.data()); if (s.size() < 22 || std::memcmp(d, "qoif", 4) != 0) return false;
  const auto be = [d](size_t i) { return static_cast<int>(static_cast<uint32_t>(d[i]) << 24 | static_cast<uint32_t>(d[i + 1]) << 16 | static_cast<uint32_t>(d[i + 2]) << 8 | d[i + 3]); }; const int w = be(4), h = be(8);
  if (w <= 0 || h <= 0 || w > 8192 || h > 8192) return false;
  out = Image(w, h); uint8_t seen[64][4] = {}, px[4] = { 0, 0, 0, 255 }; int run = 0; size_t p = 14; const size_t end = s.size() - 8;
  for (size_t i = 0; i < out.px.size(); i += 4) {
    if (run > 0) run--;
    else if (p < end) {
      const uint8_t b = d[p++];
      if (b == 0xfe && p + 3 <= end) { std::memcpy(px, d + p, 3); p += 3; } else if (b == 0xff && p + 4 <= end) { std::memcpy(px, d + p, 4); p += 4; }
      else if (b >> 6 == 0) std::memcpy(px, seen[b], 4);
      else if (b >> 6 == 1) { px[0] = static_cast<uint8_t>(px[0] + (b >> 4 & 3) - 2); px[1] = static_cast<uint8_t>(px[1] + (b >> 2 & 3) - 2); px[2] = static_cast<uint8_t>(px[2] + (b & 3) - 2); }
      else if (b >> 6 == 2) { const uint8_t c = d[p++]; const int g = (b & 63) - 32; px[0] = static_cast<uint8_t>(px[0] + g - 8 + (c >> 4)); px[1] = static_cast<uint8_t>(px[1] + g); px[2] = static_cast<uint8_t>(px[2] + g - 8 + (c & 15)); }
      else run = b & 63;
      std::memcpy(seen[(px[0] * 3 + px[1] * 5 + px[2] * 7 + px[3] * 11) % 64], px, 4);
    }
    std::memcpy(&out.px[i], px, 4);
  }
  return true;
}
std::string encodeQoi(const Image& m) {
  std::string o = "qoif"; const auto be = [&o](int v) { for (int k = 24; k >= 0; k -= 8) o += static_cast<char>(v >> k & 255); }; be(m.w); be(m.h); o += '\4'; o += '\0'; uint8_t seen[64][4] = {}, was[4] = { 0, 0, 0, 255 }; int run = 0;
  for (size_t i = 0; i < m.px.size(); i += 4) {
    const uint8_t* q = &m.px[i]; if (std::memcmp(q, was, 4) == 0) { if (++run == 62 || i + 4 == m.px.size()) { o += static_cast<char>(0xc0 | (run - 1)); run = 0; } continue; }
    if (run) { o += static_cast<char>(0xc0 | (run - 1)); run = 0; }
    const int k = (q[0] * 3 + q[1] * 5 + q[2] * 7 + q[3] * 11) % 64; if (std::memcmp(seen[k], q, 4) == 0) o += static_cast<char>(k); else { std::memcpy(seen[k], q, 4); o += static_cast<char>(0xff); o.append(reinterpret_cast<const char*>(q), 4); }
    std::memcpy(was, q, 4);
  }
  o.append(7, '\0'); o += '\1'; return o;
}
std::string toText(const std::string& b) {
  static const char* const k = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"; std::string o; o.reserve(b.size() * 4 / 3 + 4); uint32_t v = 0; int n = 0;
  for (const char c : b) { v = v << 8 | static_cast<uint8_t>(c); n += 8; while (n >= 6) { n -= 6; o += k[v >> n & 63]; } } if (n) o += k[v << (6 - n) & 63]; return o;
}
std::string fromText(const std::string& t) {
  std::string o; o.reserve(t.size() * 3 / 4); uint32_t v = 0; int n = 0;
  for (const char c : t) { const int q = c >= 'A' && c <= 'Z' ? c - 'A' : c >= 'a' && c <= 'z' ? c - 'a' + 26 : c >= '0' && c <= '9' ? c - '0' + 52 : c == '+' ? 62 : c == '/' ? 63 : -1; if (q < 0) continue; v = v << 6 | static_cast<uint32_t>(q); n += 6; if (n >= 8) { n -= 8; o += static_cast<char>(v >> n & 255); } } return o;
}
const Image& Supplies::picture(const std::string& name) {
  auto f = kept.find(name); if (f != kept.end()) return f->second;
  Image m; std::string s; if (read && read(name + ".qoi", s)) decodeQoi(s, m); return kept.emplace(name, std::move(m)).first->second;
}

// ---- the wardrobe ---------------------------------------------------------------------------------------------------
uint32_t* kitPart(Kit& k, const std::string& p) {
  return p == "base" ? &k.base : p == "trim" ? &k.trim : p == "line" ? &k.line : p == "pants" ? &k.pants : p == "stripe" ? &k.stripe : p == "helmet" ? &k.helmet : p == "gloves" ? &k.gloves : p == "gloveTrim" ? &k.gloveTrim : p == "number" ? &k.number : p == "edge" ? &k.edge : nullptr;
}
const std::vector<Club>& Wardrobe::born() const { static const std::vector<Club> list = clubs(); return list; } // asked for first before anything is changed
const Image* Wardrobe::logo(const std::string& id) const { for (const OwnLogo& l : logos) if (l.id == id) return &l.image; return nullptr; }
OwnLogo& Wardrobe::addLogo(const std::string& name, const Image& image) { int n = 1; while (logo("L" + std::to_string(n))) n++; logos.push_back({ "L" + std::to_string(n), name.empty() ? "Logo " + std::to_string(n) : name, image, 1 }); return logos.back(); }
void Wardrobe::dropLogo(const std::string& id) {
  std::erase_if(logos, [&](const OwnLogo& l) { return l.id == id; }); for (auto& m : masks) std::erase_if(m.second.layers, [&](const Layer& l) { return l.kind == Layer::Logo && l.what == id; });
  for (auto& c : changes) if (c.second.crest == "own:" + id) c.second.crest.clear();
}
void Wardrobe::dress() {
  const std::vector<Club>& b = born(); std::vector<Club>& now = clubs();
  for (size_t i = 0; i < now.size(); i++) {
    Club& c = now[i]; c.id = b[i].id; c.city = b[i].city; c.name = b[i].name; c.crest = b[i].crest; c.home = b[i].home; c.away = b[i].away; const auto f = changes.find(c.key); if (f == changes.end()) continue; const ClubChange& q = f->second;
    if (!q.id.empty()) c.id = q.id; if (!q.city.empty()) c.city = q.city; if (!q.name.empty()) c.name = q.name; if (!q.crest.empty() && (q.crest.rfind("own:", 0) != 0 || logo(q.crest.substr(4)))) c.crest = q.crest;
    for (const auto& [k, v] : q.home) if (uint32_t* p = kitPart(c.home, k)) *p = v; for (const auto& [k, v] : q.away) if (uint32_t* p = kitPart(c.away, k)) *p = v;
  }
}
namespace { std::string slotOf(int club, int goalie) { return clubs()[static_cast<size_t>(club)].key + "-" + std::to_string(goalie); } }
std::string Wardrobe::bornDesign(int club, int goalie) { return clubs()[static_cast<size_t>(club)].G[goalie].acrobat ? "blade" : "bands"; }
Mask Wardrobe::bornMask(int club, int goalie) {
  const Club& T = clubs()[static_cast<size_t>(club)]; const Kit& k = T.home; const PlayerInfo& g = T.G[goalie]; const bool dark = lum(k.base) < 0.4; Mask m;
  static const std::map<std::string, std::array<int, 2>> pats = { { "PVB", { 6, 11 } }, { "KFF", { 5, 9 } }, { "BBL", { 12, 3 } }, { "ASH", { 4, 14 } }, { "STA", { 13, 2 } }, { "DSK", { 7, 10 } } }; const auto f = pats.find(T.key);
  m.pattern = f == pats.end() ? 3 + goalie : f->second[static_cast<size_t>(goalie)]; m.colours[0] = k.base; m.colours[1] = k.trim; m.colours[2] = k.line; m.finish = goalie ? "flake" : "gloss"; m.cage = goalie ? 0x20242a : 0xd5dbe0; m.wires = g.acrobat ? "cat" : "bars";
  Layer c; c.what = T.key; c.a = 66; c.e = 6; c.size = 30; m.layers.push_back(c);
  Layer n; n.kind = Layer::Text; n.what = std::to_string(g.number); n.font = "block"; n.colour = k.line; n.edge = dark ? k.trim : k.base; n.a = 0; n.e = -52; n.size = 15; n.both = false; m.layers.push_back(n);
  Layer w = n; w.what = upper(g.last); w.font = "heavy"; w.edge = k.base; w.a = 180; w.e = 17; w.size = 25; w.bend = 0.16; m.layers.push_back(w); return m;
}
Mask Wardrobe::maskOf(int club, int goalie) const { const auto f = masks.find(slotOf(club, goalie)); return f == masks.end() ? bornMask(club, goalie) : f->second; }
void Wardrobe::setMask(int club, int goalie, const Mask& m) { if (m == bornMask(club, goalie)) masks.erase(slotOf(club, goalie)); else masks[slotOf(club, goalie)] = m; }
GoalieGear Wardrobe::gearOf(int club, int goalie) const { const auto f = gears.find(slotOf(club, goalie)); return f == gears.end() ? GoalieGear{} : f->second; }
void Wardrobe::setGear(int club, int goalie, const GoalieGear& g) { if (g.design.empty() && g.parts.empty()) gears.erase(slotOf(club, goalie)); else gears[slotOf(club, goalie)] = g; }

namespace {
/** Words that may hold spaces are written with %xx for anything odd. */
std::string pack(const std::string& s) { static const char* const hex = "0123456789abcdef"; std::string o; for (const char ch : s) { const auto c = static_cast<unsigned char>(ch); if (std::isalnum(c) || c == ':' || c == '-' || c == '_') o += ch; else { o += '%'; o += hex[c >> 4]; o += hex[c & 15]; } } return o.empty() ? "%" : o; }
std::string unpack(const std::string& s) { std::string o; for (size_t i = 0; i < s.size(); i++) if (s[i] == '%' && i + 2 < s.size() + 0 && std::isxdigit(static_cast<unsigned char>(s[i + 1]))) { o += static_cast<char>(std::stoi(s.substr(i + 1, 2), nullptr, 16)); i += 2; } else if (s[i] != '%') o += s[i]; return o; }
} // namespace
std::string Wardrobe::save() const {
  std::ostringstream o; o << "wardrobe 1\n"; const auto kits = [&o](const char* n, const std::map<std::string, uint32_t>& m) { o << ' ' << n << ' ' << m.size(); for (const auto& [k, v] : m) o << ' ' << k << ' ' << v; };
  for (const OwnLogo& l : logos) o << "logo " << l.id << ' ' << pack(l.name) << '\n';
  for (const auto& [k, c] : changes) { o << "club " << k << ' ' << pack(c.id) << ' ' << pack(c.city) << ' ' << pack(c.name) << ' ' << pack(c.crest); kits("home", c.home); kits("away", c.away); o << '\n'; }
  for (const auto& [k, g] : gears) { o << "gear " << k << ' ' << pack(g.design); kits("parts", g.parts); o << '\n'; }
  for (const auto& [k, m] : masks) {
    o << "mask " << k << ' ' << m.pattern << ' ' << m.scale << ' ' << m.colours[0] << ' ' << m.colours[1] << ' ' << m.colours[2] << ' ' << m.cage << ' ' << m.finish << ' ' << m.wires << '\n';
    for (const Layer& l : m.layers) o << "layer " << static_cast<int>(l.kind) << ' ' << pack(l.what) << ' ' << pack(l.font) << ' ' << l.a << ' ' << l.e << ' ' << l.size << ' ' << l.turn << ' ' << l.wide << ' ' << l.alpha << ' ' << l.bend << ' ' << l.both << ' ' << l.flip << ' ' << l.hidden << ' ' << l.outlined << ' ' << l.colour << ' ' << l.edge << '\n';
  }
  return o.str();
}
void Wardrobe::load(const std::string& text) {
  std::istringstream in(text); std::string line; Mask* mask = nullptr; const auto kits = [](std::istringstream& s, std::map<std::string, uint32_t>& m) { std::string n, k; size_t c = 0; uint32_t v = 0; s >> n >> c; for (size_t i = 0; i < c && i < 40 && s >> k >> v; i++) m[k] = v & 0xffffff; };
  while (std::getline(in, line)) {
    std::istringstream s(line); std::string what, a, b, c, d, k; s >> what;
    if (what == "logo") { s >> a >> b; if (!logo(a)) logos.push_back({ a, unpack(b), Image(), 1 }); }
    else if (what == "club") { ClubChange q; s >> k >> a >> b >> c >> d; q.id = unpack(a); q.city = unpack(b); q.name = unpack(c); q.crest = unpack(d); kits(s, q.home); kits(s, q.away); changes[k] = q; }
    else if (what == "gear") { GoalieGear g; s >> k >> a; g.design = unpack(a); kits(s, g.parts); gears[k] = g; }
    else if (what == "mask") { Mask m; s >> k >> m.pattern >> m.scale >> m.colours[0] >> m.colours[1] >> m.colours[2] >> m.cage >> m.finish >> m.wires; if (!s) { mask = nullptr; continue; } m.pattern = std::clamp(m.pattern, 0, kPatterns - 1); mask = &(masks[k] = m); }
    else if (what == "layer" && mask) { Layer l; int n = 0; s >> n >> a >> b >> l.a >> l.e >> l.size >> l.turn >> l.wide >> l.alpha >> l.bend >> l.both >> l.flip >> l.hidden >> l.outlined >> l.colour >> l.edge; if (!s) continue; l.kind = static_cast<Layer::Kind>(std::clamp(n, 0, 3)); l.what = unpack(a); l.font = unpack(b); mask->layers.push_back(l); }
  }
}

// ---- crests and numerals -------------------------------------------------------------------------------------------------
void drawCrest(Painter& p, const std::string& crest, const Kit& kit, double x, double y, double r, std::optional<uint32_t> asked) {
  std::string name = crest; if (name.rfind("own:", 0) == 0) { if (const Image* m = wardrobe.logo(name.substr(4)); m && !m->empty()) { const double k = 2 * r / std::max(m->w, m->h); p.image(*m, x - m->w * k / 2, y - m->h * k / 2, m->w * k, m->h * k); return; } name = "wave"; }
  const CrestShape* c = &crestShapes()[0]; for (const CrestShape& q : crestShapes()) if (name == q.name) c = &q;
  const bool pale = lum(kit.base) > 0.5; uint32_t dark = kit.base; for (const uint32_t q : { kit.trim, kit.line, 0x101318u }) if (lum(q) < lum(dark)) dark = q;
  const auto col = [&](char k) { return k == 'a' ? (pale ? kit.trim : mixRgb(kit.base, 0, 0.12)) : k == 'b' ? (pale ? kit.line : kit.trim) : k == 'c' ? 0xf6f7f8u : mixRgb(dark, 0x05070a, 0.5); }; const uint32_t line = asked ? *asked : pale ? mixRgb(kit.trim, 0, 0.35) : 0xf3f5f6;
  const Affine keep = p.now; p.now = keep * Affine::move(x, y) * Affine::scale(r / 100, r / 100) * Affine::move(-100, -100); const double fine = maxd(1, r / 60); const Path edge = Path::parse(c->edge, fine); p.stroke(edge, 9, Colour::hex(line)); p.fill(edge, Colour::hex(line));
  for (const CrestShape::Part& q : c->parts) { const Path d = Path::parse(q.path, fine); const Affine at = p.now; p.fill(d, Colour::hex(col(q.colour)), true); if (q.mirrored) { p.now = at * Affine::move(200, 0) * Affine::scale(-1, 1); p.fill(d, Colour::hex(col(q.colour)), true); p.now = at; } }
  p.now = keep;
}
void drawDigits(Painter& p, const std::string& s, double x, double y, double h, const Colour& fill, const Colour& edge, double width) {
  const Affine keep = p.now; const double k = h / 100, total = static_cast<double>(s.size()) * 68 - 8;
  for (int pass = width > 0 ? 0 : 1; pass < 2; pass++) for (size_t i = 0; i < s.size(); i++) {
    if (s[i] < '0' || s[i] > '9') continue;
    p.now = keep * Affine::move(x, y) * Affine::scale(k, k) * Affine::move(-total / 2 + static_cast<double>(i) * 68, -50); const Path d = Path::parse(kDigits[s[i] - '0']); if (pass) p.fill(d, fill, true); else p.stroke(d, width * 2, edge, true);
  }
  p.now = keep;
}
Image crestPicture(const std::string& crest, const Kit& kit, int size) { Image m(size, size); Painter p(m); drawCrest(p, crest, kit, size / 2.0, size / 2.0, size * 0.47); return m; }

// ---- jerseys --------------------------------------------------------------------------------------------------------------------
Image jerseyPicture(const Club& club, const Kit& k, bool goalie) {
  constexpr int S = 1024; const std::string kind = goalie ? "goalie" : "skater"; const Image &sewn = supplies.picture(kind + "_sewn"), &cut = supplies.picture(kind + "_cut_" + club.key), &crest = supplies.picture(kind + "_crest");
  // the cloth before it is sewn: the club's colour, slashes on the flanks, and the crest
  constexpr int BIG = S * 2; Image flat(BIG, BIG); flat.fill(Colour::hex(k.base)); Painter p(flat); const double SX = BIG / 1.42, SY = BIG / 1.48; int slash = 0; for (const JerseyCut& c : jerseyCuts()) if (club.key == c.club) slash = c.slash;
  const auto wedge = [&](double cx, double s, std::initializer_list<P2> pts, uint32_t col) { Path q; std::vector<P2> o; for (const P2& v : pts) o.push_back({ cx * BIG + s * v.x * SX, (1 - v.y) * BIG }); q.add(std::move(o), true); p.fill(q, Colour::hex(col)); };
  if (slash) for (const double cx : { 0.25, 0.75 }) for (const double s : { -1.0, 1.0 }) { wedge(cx, s, { { 0.31, 0.72 }, { 0.14, 0.50 }, { 0.20, 0.50 }, { 0.31, 0.645 } }, k.trim); if (slash > 1) wedge(cx, s, { { 0.31, 0.748 }, { 0.115, 0.50 }, { 0.130, 0.50 }, { 0.31, 0.728 } }, k.line); }
  { const Affine keep = p.now; p.now = Affine::move(0.25 * BIG, 0.2 * BIG) * Affine::scale(1, SY / SX); drawCrest(p, club.crest, k, 0, 0, 0.138 * SX); p.now = keep; }
  // then every point takes its share of each colour
  const bool pale = lum(k.base) > 0.5; uint32_t bright = k.base; for (const uint32_t q : { k.trim, k.line }) if (lum(q) > lum(bright)) bright = q;
  const Light trim = light(k.trim), line = light(k.line), neck = light(pale ? k.trim : bright), inset = light(pale ? k.line : k.trim), lace = light(pale ? 0xf2f1ec : 0xf4f3ee); double lin[256]; for (int i = 0; i < 256; i++) lin[i] = toLight(i / 255.0);
  Image out(S, S); if (sewn.w != S || cut.w != S || crest.w != S) return halved(flat);
  parallelRows(S, [&](int from, int to) {
    for (int y = from; y < to; y++) for (int x = 0; x < S; x++) {
      const uint8_t *w = sewn.at(x, y), *c = cut.at(x, y), *q = crest.at(x, y); double u = (x + 0.5) / S, v = (y + 0.5) / S; if (q[2] > 127) { u += (q[0] / 255.0 - 0.5) / 8; v -= (q[1] / 255.0 - 0.5) / 8; }
      const Colour f = flat.sample(u, v); const double tr = c[0] / 255.0, li = c[1] / 255.0, ne = w[1] / 255.0, in = w[2] / 255.0, la = w[3] / 255.0, ba = maxd(0, w[0] / 255.0 - tr - li - ne - in - la);
      const double br = lin[byteFrom(f.r)], bg = lin[byteFrom(f.g)], bb = lin[byteFrom(f.b)]; uint8_t* o = out.at(x, y);
      o[0] = back(br * ba + trim.r * tr + line.r * li + neck.r * ne + inset.r * in + lace.r * la + 0.004); o[1] = back(bg * ba + trim.g * tr + line.g * li + neck.g * ne + inset.g * in + lace.g * la + 0.004); o[2] = back(bb * ba + trim.b * tr + line.b * li + neck.b * ne + inset.b * in + lace.b * la + 0.005); o[3] = 255;
    }
  });
  return out;
}
Image numbersPicture(const Club& club, int size) {
  Image m(size, size); m.fill({ 0, 0, 0, 1 }); Painter p(m); const double w = size / 4.0, h = size / 5.0; const Colour red{ 1, 0, 0 }, green{ 0, 1, 0 }; int i = 0;
  for (const PlayerInfo* q : club.all()) {
    const double x = (i % 4) * w, y = (i / 4) * h; i++; if (i > 20) break; p.clipTo(std::ceil(x + 2), std::ceil(y + 2), w - 4, h - 4);
    drawDigits(p, std::to_string(q->number), x + w / 2, y + h * 0.615, h * 0.60, red, green, 7);
    if (q->letter) p.text("bold", std::string(1, q->letter), x + w * 0.062, y + h * 0.42, h * 0.17, red, Align::Centre, 0, h * 0.022, green);
    const std::string t = upper(q->last); const double f = h * 0.185, full = fonts.width("bold", t, f, f * 0.06), fit = mind(1, w * 0.90 / full); double cx = x + w / 2 - full * fit / 2;
    for (const char c : t) { const std::string one(1, c); const double k = (cx - x - w / 2) / (w / 2); const Affine keep = p.now; p.now = Affine::move(cx, y + h * 0.160 + k * k * h * 0.030) * Affine::scale(fit, 1); p.text("bold", one, 0, 0, f, red); p.now = keep; cx += (fonts.width("bold", one, f) + f * 0.06) * fit; }
  }
  return m;
}

// ---- equipment --------------------------------------------------------------------------------------------------------------------
namespace {
const char* const kZones[] = { "none", "pants", "pantsStripe", "shell", "shellTrim", "glove", "gloveAccent", "palm", "sock", "sockA", "sockB", "boot", "bootAccent", "holder", "steel", "strap", "pad", "padA", "padB", "cage", "foam", "trouser", "tape", "lace", "pg00", "pg01", "pg02", "pg10", "pg11", "pg12", "pg20", "pg21", "pg22", "liner", "netgap", "elastic", "pg001", "pg011", "pg021", "pg101", "pg111", "pg121", "pg201", "pg211", "pg221", "pg002", "pg012", "pg022", "pg102", "pg112", "pg122", "pg202", "pg212", "pg222" };
constexpr int kZoneCount = sizeof(kZones) / sizeof(kZones[0]);
/** The paint jobs of the pads share one map: pgXYZ is colour X when banded, Y when bladed, Z (none: 0) with long stripes. */
std::string padZone(const std::string& n, const std::string& design) {
  static const char* const banded[3] = { "pad", "padA", "padCut" }; static const char* const other[3] = { "pad", "padA", "padB" };
  return design == "bands" ? banded[n[2] - '0'] : design == "blade" ? other[n[3] - '0'] : design == "sweep" ? other[n.size() > 4 ? n[4] - '0' : 0] : "pad";
}
} // namespace
std::map<std::string, uint32_t> gearColours(const Kit& k, bool goalie) {
  const bool pale = lum(k.base) > 0.5; const uint32_t second = pale ? k.trim : k.base;
  return { { "none", 0x202226 }, { "palm", goalie ? 0xdcdddb : 0x43403b }, { "liner", 0xd2d3cf }, { "netgap", 0x5a5f64 }, { "elastic", 0xcfc4a2 }, { "boot", 0x0e0f11 }, { "bootAccent", 0x8b9299 }, { "holder", 0xeceeef }, { "steel", 0xdfe5ea }, { "strap", 0x17181a }, { "cage", 0xcdd3d8 }, { "foam", 0x141517 }, { "trouser", 0x0b0c0e }, { "tape", 0xece9e1 }, { "lace", 0xebe8e0 }, { "pad", 0xf3f4f4 },
    { "pants", k.pants }, { "pantsStripe", k.stripe }, { "shell", k.helmet }, { "shellTrim", k.trim }, { "glove", k.gloves }, { "gloveAccent", k.gloveTrim }, { "sock", k.base }, { "sockA", k.trim }, { "sockB", k.line }, { "padA", second }, { "padB", pale ? k.line : k.trim } };
}
Image gearPicture(const Kit& kit, bool goalie, const GoalieGear* own, const std::string& design, uint32_t cage) {
  const Image& z = supplies.picture(goalie ? "goalie_zone" : "skater_zone"); std::map<std::string, uint32_t> c = gearColours(kit, goalie); if (goalie) c["cage"] = cage; if (own) for (const auto& [n, v] : own->parts) c[n] = v; if (!c.count("padCut")) c["padCut"] = c["pad"];
  if (z.empty()) { Image none(4, 4); none.fill(Colour::hex(kit.pants)); return none; }
  uint8_t pal[256][4] = {}; for (int i = 0; i < kZoneCount; i++) { std::string n = kZones[i]; const bool shell = goalie && (n == "shell" || n == "shellTrim"); if (n[0] == 'p' && n[1] == 'g') n = padZone(n, design); const auto f = c.find(n); const uint32_t v = f == c.end() ? 0x202226 : f->second; pal[i][0] = static_cast<uint8_t>(v >> 16); pal[i][1] = static_cast<uint8_t>(v >> 8); pal[i][2] = static_cast<uint8_t>(v); pal[i][3] = shell ? 0 : 255; }
  Image o(z.w / 2, z.h / 2); // four cells under each point, so edges between two colours stay smooth
  parallelRows(o.h, [&](int from, int to) { for (int y = from; y < to; y++) { const uint8_t *a = z.at(0, y * 2), *b = z.at(0, y * 2 + 1); uint8_t* d = o.at(0, y); for (int x = 0; x < o.w; x++, a += 8, b += 8, d += 4) { const uint8_t *p = pal[a[0]], *q = pal[a[4]], *r = pal[b[0]], *s = pal[b[4]]; for (int k = 0; k < 4; k++) d[k] = static_cast<uint8_t>((p[k] + q[k] + r[k] + s[k] + 2) >> 2); } } });
  return o;
}

// ---- sticks ---------------------------------------------------------------------------------------------------------------------------
namespace {
constexpr double SW = 128, SH = 2048;
void stickBand(Painter& p, double v0, double v1, uint32_t c) { p.rect(0, SH - v1 * SH, SW, (v1 - v0) * SH, Colour::hex(c)); }
/** The name along both flat sides of the shaft. */
void stickWord(Painter& p, const std::string& t, double v, double size, double wide, uint32_t c) { for (const int s : { 0, 1 }) { const Affine keep = p.now; p.now = Affine::move(((s ? 48 : 16) * 0.92 + 2.5) * 2, SH - v * SH) * Affine::turn(s ? kPi / 2 : -kPi / 2) * Affine::scale(wide, 1); p.text("slant", t, 0, 1, size * 2, Colour::hex(c), Align::Centre); p.now = keep; } }
void stickTape(Painter& p, double v0, double v1, double step, double wide, uint32_t a, uint32_t b) { stickBand(p, v0, v1, a); for (double v = v0; v < v1; v += step) stickBand(p, v, v + wide, b); }
} // namespace
Image stickPicture(int deck) {
  static const struct { uint32_t a, b; const char* name; } D[kDecks] = { { 0x15171a, 0xd8dde1, "RIVET 7" }, { 0x1a1c20, 0xc8322b, "KESTREL" }, { 0xe9ebec, 0x1d2126, "NORDSKAR" }, { 0x14181c, 0x2f8fd0, "VOLT 90" }, { 0x191a1c, 0xe2b23a, "TAMARACK" } };
  const auto& d = D[std::clamp(deck, 0, kDecks - 1)]; Image m(static_cast<int>(SW), static_cast<int>(SH)); m.fill(Colour::hex(d.a)); Painter p(m); stickBand(p, 0.30, 0.52, d.b); stickBand(p, 0.325, 0.495, d.a); stickWord(p, d.name, 0.41, 15, 1.1 * 2, d.b);
  stickTape(p, 0, 0.11, 0.013, 0.002, 0xefede6, 0xcfccc2); stickBand(p, 0, 0.018, 0xdcd9cf); stickTape(p, 0.835, 0.985, 0.014, 0.002, deck == 2 ? 0xe9e7e0 : 0x17181a, deck == 2 ? 0xc9c6bd : 0x2a2c2f); return m;
}
Image goalieStickPicture(const Kit& k) {
  Image m(static_cast<int>(SW), static_cast<int>(SH)); m.fill(Colour::hex(k.base)); Painter p(m); stickBand(p, 0.44, 0.76, k.trim);
  for (int i = 0; i < 9; i++) { const double v = 0.09 + i * 0.040; Path q; const auto y = [](double t) { return SH - t * SH; }; q.add({ { 0, y(v) }, { SW, y(v + 0.030) }, { SW, y(v + 0.045) }, { 0, y(v + 0.015) } }, true); p.fill(q, Colour::hex(i % 3 == 2 ? k.line : k.trim)); }
  stickWord(p, "TAMARACK", 0.60, 15, 4.0 * 2, std::fabs(lum(k.base) - lum(k.trim)) < 0.06 ? k.line : k.base); stickTape(p, 0.765, 1, 0.016, 0.0022, 0xece7da, 0xcbc5b5); stickTape(p, 0, 0.075, 0.012, 0.002, 0xefede6, 0xcfccc2); return m;
}

// ---- the ice ------------------------------------------------------------------------------------------------------------------------------
namespace {
struct Ink { double r = 0, g = 0, b = 0, a = 0; void lay(double m, const Light& c) { if (m <= 0) return; r = mix(r, c.r, m); g = mix(g, c.g, m); b = mix(b, c.b, m); a = mix(a, 1, m); } };
double within(double d, double px) { return 1 - smooth(-px, px, d); }
double barOf(double x, double a, double px) { return within(std::fabs(x) - a, px); }
/** Every line of the rink at a point, in metres. px: half the size of a point of the picture. */
Ink rinkLines(double x, double z, double px) {
  using namespace rink; const double ax = std::fabs(x), az = std::fabs(z); constexpr Light red{ .62, .018, .045 }, blue{ .012, .085, .46 }; Ink c;
  { const double gx = GOAL - ax, cr = maxd(std::hypot(gx, az) - 1.83, maxd(az - 1.22, -gx)); c.lay(within(cr, px) * .80, { .20, .52, .80 }); if (gx > -.03) c.lay(within(std::fabs(cr + .025) - .0254, px), red); }
  c.lay(barOf(ax - 27.13, .0254, px), red); if (ax > 27.13) { const double t = clampd((ax - 27.13) / 3.35, 0, 1); c.lay(within(std::fabs(az - mix(3.35, 4.27, t)) - .0254, px), red); }
  c.lay(barOf(ax - 7.7725, .1524, px), blue); c.lay(barOf(ax, .1524, px), red); { double f = z / .61; f -= std::floor(f); c.lay(barOf(ax, .028, px) * barOf(f - .5, .30, px / .61), { .92, .92, .92 }); }
  { const double r = std::hypot(x, z); c.lay(within(std::fabs(r - 4.57) - .0254, px), blue); c.lay(within(r - .1524, px), blue); } { const double r = std::hypot(x, z - 12.95); c.lay(within(std::fabs(r - 3.05) - .0254, px), red); }
  { const double qx = ax - 21.03, qz = az - 6.71, bx = std::fabs(qx), bz = std::fabs(qz), r = std::hypot(qx, qz); c.lay(within(std::fabs(r - 4.57) - .0254, px), red); c.lay(within(std::fabs(r - .28) - .025, px), red); c.lay(within(maxd(r - .255, bx - .18), px), red);
    c.lay(within(maxd(std::fabs(bx - .85) - .0254, std::fabs(bz - 4.90) - .305), px), red); c.lay(within(mind(maxd(std::fabs(bz - .2286) - .0254, std::fabs(bx - 1.22) - .61), maxd(std::fabs(bx - .61) - .0254, std::fabs(bz - .686) - .457)), px), red); }
  { const double qx = ax - 6.10, qz = az - 6.71, r = std::hypot(qx, qz); c.lay(within(std::fabs(r - .28) - .025, px), red); c.lay(within(maxd(r - .255, std::fabs(qx) - .18), px), red); }
  return c;
}
constexpr double IX = 64, IZ = 32;                                                     // what the picture covers, in metres
} // namespace
Image iceArt(const Club& T, const std::string& arena, int width) { // laid straight on the plan of the rink
  Image m(width, width / 2); Painter p(m); const double s = m.w / IX; const Kit& k = T.home; const auto at = [&](double x, double z) { return P2{ (x + IX / 2) * s, (z + IZ / 2) * s }; };
  { const P2 c = at(0, 0); drawCrest(p, T.crest, k, c.x, c.y, 3.8 * s * 0.957, lum(k.base) < 0.2 ? mixRgb(k.trim, 0xffffff, 0.15) : k.line); }
  const auto word = [&](const std::string& t, double x, double z, double w, double size, uint32_t c, const char* font) { const P2 q = at(x, z); fitText(p, font, upper(t), q.x, q.y, size * s, Colour::hex(c), w * 0.94 * s); };
  const uint32_t second = lum(k.trim) > 0.75 ? mixRgb(k.trim, k.base, 0.45) : k.trim; for (const double z : { -9.6, 9.6 }) { word(T.city, -4.1, z, 5.2, 1.07, k.base == 0x12161a ? 0x1c2a2d : k.base, "slant"); word(T.name, 4.1, z, 5.2, 1.07, second, "slant"); }
  word(arena, -15.0, 0, 6.2, 1.03, 0x2b3a49, "bold"); word("FULL STRENGTH", 15.0, 0, 6.2, 1.15, 0x39495a, "slant"); return m;
}
void iceRows(Image& out, const Image& art, int from, int to, bool bare) {
  const double sx = IX / out.w, sz = IZ / out.h, px = sx * 0.62; const auto rnd = [](int x, int y) { const auto h = static_cast<uint32_t>(x * 374761393 + y * 668265263); return ((h ^ h >> 13) * 1274126177u >> 16 & 255) / 255.0; };
  for (int y = from; y < to; y++) for (int x = 0; x < out.w; x++) {
    const double wx = (x + 0.5) * sx - IX / 2, wz = (y + 0.5) * sz - IZ / 2; Ink ink = bare ? Ink{} : rinkLines(wx, wz, px); const Colour a = art.sample((x + 0.5) / out.w, (y + 0.5) / out.h);
    double c[3] = { ink.r, ink.g, ink.b }; if (ink.a > 0) for (double& v : c) v /= maxd(ink.a, 1e-6); if (a.a > 0 && ink.a < .99) { const double k = ink.a; c[0] = mix(toLight(a.r), c[0], k); c[1] = mix(toLight(a.g), c[1], k); c[2] = mix(toLight(a.b), c[2], k); ink.a = maxd(ink.a, a.a * .92); }
    // cloudy white under the paint
    const double u = wx * 0.7, v = wz * 0.7; const int iu = static_cast<int>(std::floor(u)), iv = static_cast<int>(std::floor(v)); const double fu = ease(u - iu), fv = ease(v - iv), cloud = mix(mix(rnd(iu, iv), rnd(iu + 1, iv), fu), mix(rnd(iu, iv + 1), rnd(iu + 1, iv + 1), fu), fv) * 0.6;
    const double k = ink.a * .93, base[3] = { mix(.775, .735, cloud), mix(.835, .800, cloud), mix(.875, .845, cloud) }, tint[3] = { .93, .97, 1 }; uint8_t* o = out.at(x, y); for (int q = 0; q < 3; q++) o[q] = back(mix(base[q], c[q] * tint[q], k)); o[3] = byteFrom(ink.a); // how much paint: it shows through however chewed up the top gets
  }
}
void icePicture(Image& out, const Club& home, const std::string& arena, int from, int to) { iceRows(out, iceArt(home, arena), from, to); }

// ---- the scoreboard over centre ice ------------------------------------------------------------------------------------------------------------
Image scoreboardPicture(const Match& W, const std::string& arena, const BigMessage* big, double t) {
  Image m(1024, 512); m.fill(Colour::hex(0x05070b)); Painter p(m); const Rules& R = W.rules; const Colour white{ 1, 1, 1 };
  if (big) {
    const Club& T = clubs()[static_cast<size_t>(W.club[big->team])]; const Kit& k = big->team ? T.away : T.home; m.fill(Colour::hex(strong(k))); p.alpha = 0.25; drawCrest(p, T.crest, k, 512, 256, 330); p.alpha = 1;
    fitText(p, "slant", big->text, 512, 215 + 8 * std::sin(t * 9), big->text.size() > 7 ? 190 : 260, white, 980); if (!big->sub.empty()) fitText(p, "bold", big->sub, 512, 420, 74, white, 960); return m;
  }
  for (const int i : { 0, 1 }) { const Club& T = clubs()[static_cast<size_t>(W.club[i])]; const Kit& k = i ? T.away : T.home; p.rect(i ? 520 : 8, 8, 496, 300, Colour::hex(strong(k))); drawCrest(p, T.crest, k, i ? 900 : 124, 122, 92); p.text("bold", std::to_string(R.score[i]), i ? 660 : 364, 126, 190, white, Align::Centre); fitText(p, "bold", upper(T.name), i ? 768 : 256, 266, 52, white, 470); }
  p.text("bold", clockText(R.clock), 512, 400, 150, Colour::hex(0xffd45e), Align::Centre); const Colour grey = Colour::hex(0xc9d3dc); p.text("bold", "PERIOD " + std::to_string(std::min(R.period, 4)), 160, 366, 44, grey, Align::Centre); p.text("bold", "SHOTS " + std::to_string(W.stats[0].shots) + " : " + std::to_string(W.stats[1].shots), 860, 366, 44, grey, Align::Centre);
  fitText(p, "text", "FULL STRENGTH HOCKEY", 160, 440, 38, grey, 290); fitText(p, "text", arena, 860, 440, 38, grey, 290); return m;
}
Image ribbonPicture(const Match& W) {
  Image m(2048, 64); m.fill(Colour::hex(0x04060c)); Painter p(m); const Club& h = clubs()[static_cast<size_t>(W.club[0])]; double x = 20;
  const std::pair<std::string, uint32_t> parts[] = { { upper(h.name), h.home.trim }, { "VELKOR", 0xffffff }, { std::to_string(W.rules.score[0]) + " - " + std::to_string(W.rules.score[1]), 0xffd45e }, { "BRIGHTWATER", 0x9be0ee }, { "MAKE SOME NOISE", 0xffffff }, { "OSTWIN RAIL", 0xff8d80 } };
  for (const auto& [t, c] : parts) { const double w = fonts.width("bold", t, 50); p.text("bold", t, x, 32, w > 330 ? 50 * 330 / w : 50, Colour::hex(c)); x += 341; } return m;
}
Image bannerPicture(const Club& home, int i) {
  static const char* const lines[kBanners][2] = { { "FOUNDED", "1951" }, { "CUP", "WINNERS" }, { "DIVISION", "TITLE" }, { "CUP", "FINAL" }, { "DIVISION", "TITLE" }, { "THE BARN", "IS LOUD" } };
  const Kit& k = home.home; Image m(256, 416); m.fill(Colour::hex(k.trim)); Painter p(m); p.rect(2, 2, 252, 412, Colour::hex(k.base)); p.rect(4, 4, 248, 408, Colour::hex(k.trim)); p.rect(14, 14, 228, 388, Colour::hex(k.base));
  drawCrest(p, home.crest, k, 128, 138, 88); fitText(p, "bold", lines[i][0], 128, 270, 56, Colour::hex(k.line), 212); fitText(p, "slant", lines[i][1], 128, 336, 72, Colour::hex(k.trim), 212); return m;
}

} // namespace fsh
