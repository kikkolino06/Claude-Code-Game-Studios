// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#include "FshStudio.h"
#include <algorithm>
#include <cstring>

namespace fsh {
using namespace tone;

// ---- the drawing board ---------------------------------------------------------------------------------------------
namespace { constexpr int BS = Board::kSize; const Affine OTHER{ -1, 0, 0, 1, BS, 0 }; }
void Board::remember() { steps.push_back(picture); if (steps.size() > 24) steps.erase(steps.begin()); }
void Board::undo() { if (steps.empty()) return; picture = std::move(steps.back()); steps.pop_back(); version++; }
void Board::wipe() { remember(); picture = Image(BS, BS); id.clear(); version++; }
void Board::both(Image& on, const std::function<void(Painter&)>& f) const { Painter p(on); f(p); if (mirror) { p.now = OTHER; f(p); } }
void Board::stroke(P2 a, P2 b) {
  both(picture, [&](Painter& p) { p.erase = tool == "rub"; const Colour c = Colour::hex(colour); if (std::hypot(a.x - b.x, a.y - b.y) > 0.3) p.line(a, b, size, c); p.disc(b.x, b.y, size / 2, c); }); version++;
}
void Board::figure(Image& on, P2 a, P2 b) const {
  both(on, [&](Painter& p) {
    const Colour c = Colour::hex(colour); const double x = mind(a.x, b.x), y = mind(a.y, b.y), w = std::fabs(a.x - b.x), h = std::fabs(a.y - b.y);
    if (tool == "line") { if (w + h > 0.3) p.line(a, b, size, c); p.disc(a.x, a.y, size / 2, c); p.disc(b.x, b.y, size / 2, c); }
    else if (tool == "box") { Path q; q.add({ { x, y }, { x + w, y }, { x + w, y + h }, { x, y + h } }, true); p.fill(q, c); }
    else { Path q; std::vector<P2> o; for (int i = 0; i < 90; i++) o.push_back({ x + w / 2 + std::cos(kTau * i / 90) * w / 2, y + h / 2 + std::sin(kTau * i / 90) * h / 2 }); q.add(std::move(o), true); p.fill(q, c); }
  });
}
void Board::press(P2 p) {
  remember(); at = from = p;
  if (tool == "fill") { const Colour c = Colour::hex(colour); flood(p, 70, &c); if (mirror) flood({ BS - p.x, p.y }, 70, &c); at.reset(); version++; } else if (tool == "brush" || tool == "rub") stroke(p, p);
}
void Board::move(P2 p) { if (!at) return; if (tool == "brush" || tool == "rub") { if (std::hypot(p.x - at->x, p.y - at->y) < 0.4) return; stroke(*at, p); } else if (p.x != at->x || p.y != at->y) version++; at = p; }
void Board::lift() { if (at && from && tool != "brush" && tool != "rub" && tool != "fill") { figure(picture, *from, *at); version++; } at.reset(); from.reset(); }
Image Board::seen() const { Image o = picture; if (at && from && (tool == "line" || tool == "box" || tool == "oval")) figure(o, *from, *at); return o; }
void Board::flood(P2 start, int near, const Colour* paint) {
  const int x0 = std::clamp(static_cast<int>(start.x), 0, BS - 1), y0 = std::clamp(static_cast<int>(start.y), 0, BS - 1); std::vector<uint8_t> known(static_cast<size_t>(BS) * BS); std::vector<int> open{ y0 * BS + x0 }, hit; known[static_cast<size_t>(open[0])] = 1;
  uint8_t ref[4]; std::memcpy(ref, picture.at(x0, y0), 4); const auto px = [&](int i) { return &picture.px[static_cast<size_t>(i) * 4]; };
  const auto like = [&](int i) { const uint8_t* d = px(i); if (ref[3] < 30) return d[3] < 140; return d[3] >= 30 && std::abs(d[0] - ref[0]) + std::abs(d[1] - ref[1]) + std::abs(d[2] - ref[2]) < near; };
  while (!open.empty()) {
    const int i = open.back(); open.pop_back(); if (!like(i)) { if (paint) hit.push_back(i); continue; } hit.push_back(i); const int x = i % BS, y = i / BS;
    const auto go = [&](bool ok, int k) { if (ok && !known[static_cast<size_t>(k)]) { known[static_cast<size_t>(k)] = 1; open.push_back(k); } }; go(x > 0, i - 1); go(x < BS - 1, i + 1); go(y > 0, i - BS); go(y < BS - 1, i + BS);
  }
  std::vector<uint8_t> edge(hit.size()); for (size_t k = 0; k < hit.size(); k++) edge[k] = ref[3] < 30 && !like(hit[k]); // the soft rim of a line round the hole keeps its own colour
  for (size_t k = 0; k < hit.size(); k++) { uint8_t* d = px(hit[k]); if (!paint) { d[3] = 0; continue; } const double own = edge[k] ? d[3] / 255.0 : 0; const double c[3] = { paint->r * 255, paint->g * 255, paint->b * 255 }; for (int q = 0; q < 3; q++) d[q] = static_cast<uint8_t>(d[q] * own + c[q] * (1 - own) + .5); d[3] = 255; }
}
Board::Bounds Board::bounds() const { Bounds b; for (int y = 0; y < BS; y++) for (int x = 0; x < BS; x++) if (picture.at(x, y)[3] > 12) { b.x0 = std::min(b.x0, x); b.x1 = std::max(b.x1, x); b.y0 = std::min(b.y0, y); b.y1 = std::max(b.y1, y); } return b; }
bool Board::blank() const { return bounds().x1 < 0; }
void Board::cutOut() {
  const Bounds b = bounds(); if (b.x1 < 0) return; remember(); const auto k = [](int v) { return static_cast<double>(v); };
  for (const P2& p : { P2{ k(b.x0 + 1), k(b.y0 + 1) }, P2{ k(b.x1 - 1), k(b.y0 + 1) }, P2{ k(b.x0 + 1), k(b.y1 - 1) }, P2{ k(b.x1 - 1), k(b.y1 - 1) } }) flood(p, 90, nullptr); version++;
}
void Board::bring(const Image& m) { if (m.empty()) return; remember(); picture = Image(BS, BS); id.clear(); Painter p(picture); const double k = 500.0 / std::max(m.w, m.h); p.image(m, BS / 2 - m.w * k / 2, BS / 2 - m.h * k / 2, m.w * k, m.h * k); version++; }
Image Board::trimmed() const {
  const Bounds b = bounds(); if (b.x1 < 0) return {}; Image cut(b.x1 - b.x0 + 1, b.y1 - b.y0 + 1); for (int y = 0; y < cut.h; y++) std::copy_n(picture.at(b.x0, b.y0 + y), static_cast<size_t>(cut.w) * 4, cut.at(0, y));
  Image o(BS, BS); Painter p(o); const double k = static_cast<double>(BS) / std::max(cut.w, cut.h); p.image(cut, (BS - cut.w * k) / 2, (BS - cut.h * k) / 2, cut.w * k, cut.h * k); return o;
}
Image paperPicture() {
  Image o(1024, 272); const auto h = [](double x, double y) { const double v = std::sin(x * 41.3 + y * 289.1) * 45758.5; return v - std::floor(v); };
  const auto n = [&](double x, double y) { const double i = std::floor(x), j = std::floor(y); double f = x - i, g = y - j; f *= f * (3 - 2 * f); g *= g * (3 - 2 * g); return (h(i, j) * (1 - f) + h(i + 1, j) * f) * (1 - g) + (h(i, j + 1) * (1 - f) + h(i + 1, j + 1) * f) * g; };
  parallelRows(o.h, [&](int a, int b) { for (int y = a; y < b; y++) for (int x = 0; x < o.w; x++) {
    const double X = ((x + .5) / o.w - .5) * 60, Y = (1 - (y + .5) / o.h) * 16, dx = X * .13, dy = (Y - 1.6) * .22, c = std::exp(-dx * dx - dy * dy), m = .55 * n(X * .5 + 40, Y * .9) + .3 * n(X * 1.3 + 90, Y * 1.3) + .15 * n(X * 3.1 + 170, Y * 3.1), g = (.050 + .185 * c) * (.86 + .28 * m) + .10 * std::exp(-Y * 1.3) * (.5 + m);
    uint8_t* d = o.at(x, y); const double t[3] = { .97, 1, 1.03 }; for (int k = 0; k < 3; k++) { const double l = sat(g * t[k]); d[k] = static_cast<uint8_t>((l <= .0031308 ? l * 12.92 : 1.055 * std::pow(l, 1 / 2.4) - .055) * 255 + .5); } d[3] = 255; } });
  return o;
}

// ---- small things ----------------------------------------------------------------------------------------------------
namespace {
constexpr uint32_t kTints[] = { 0xffffff, 0xd5dbe0, 0x8a939b, 0x2b2f33, 0x0c0d0f, 0xc8102e, 0x7a1020, 0xf07a1f, 0xffc531, 0xd9a92c, 0x1e7a3c, 0x0f3d2a, 0x17a59b, 0x58b7e8, 0x1f58c7, 0x0c2146, 0x4b2a86, 0xe85aa0 };
constexpr double D = kPi / 180; const Vec3 kMaskAt{ 0, 1.546 - 1.524416, .180 - .16584 }, kMaskR{ .112, .184, .146 }; // the egg, from the head's joint
struct Range { const char* path; const char* name; double lo, hi, step; const char* unit; };
constexpr const char* DEG = "\xC2\xB0";
const Range kRanges[] = {
  { "m.scale", "Size of the pattern", .5, 2, .05, "" }, { "l.bend", "Curve", -.6, .6, .02, "" }, { "l.size", "Size", 4, 70, 1, "" }, { "l.wide", "Width", .4, 2.2, .02, "" }, { "l.turn", "Tilt", -180, 180, 1, DEG },
  { "l.a", "Round the head", -180, 180, 1, DEG }, { "l.e", "Up and down", -85, 88, 1, DEG }, { "l.alpha", "Strength", .1, 1, .05, "" }, { "b.size", "Brush size", 2, 80, 1, "" },
};
const Range* rangeOf(const std::string& path) { for (const Range& r : kRanges) if (path == r.path) return &r; return nullptr; }
std::string brief(double v) { v = std::round(v * 100) / 100; char b[24]; std::snprintf(b, sizeof b, "%g", v == 0 ? 0.0 : v); return b; }
Vec3 toHsv(uint32_t c) { const Colour q = Colour::hex(c); const double r = q.r, g = q.g, b = q.b, hi = maxd(r, maxd(g, b)), lo = mind(r, mind(g, b)), k = hi - lo; double h = 0; if (k > 1e-6) { h = hi == r ? (g - b) / k : hi == g ? 2 + (b - r) / k : 4 + (r - g) / k; h /= 6; if (h < 0) h += 1; } return { h, hi > 0 ? k / hi : 0, hi }; }
uint32_t fromHsv(const Vec3& v) { const auto f = [&](double n) { const double k = std::fmod(n + v.x * 6, 6); return static_cast<float>(v.z - v.z * v.y * maxd(0, mind(1, mind(k, 4 - k)))); }; return Colour(f(5), f(3), f(1)).rgb(); }
bool starts(const std::string& s, const char* with) { return s.rfind(with, 0) == 0; }
std::string upTo(std::string s) { for (char& c : s) if (c >= 'a' && c <= 'z') c = static_cast<char>(c - 32); return s; }
} // namespace

// ---- the page ---------------------------------------------------------------------------------------------------------
/** A column that pieces are put into, from the top down. */
struct Studio::Pen {
  Studio& s; Ui& ui; Draw& d; double x, y, w, r, cx; double line = 0;
  Pen(Studio& of, Ui& u, double px, double py, double pw) : s(of), ui(u), d(u.d), x(px), y(py), w(pw), r(u.d.rem), cx(px) {}
  bool in(double h) const { return y + h > ui.top && y < ui.bottom; }
  void rest() { if (cx > x) { cx = x; y += line + .35 * r; } line = 0; }
  void gap(double k) { rest(); y += k * r; }
  void head(const std::string& t) { rest(); y += .7 * r; if (in(2 * r)) d.fit("bold", t, x, y + .8 * r, 1.25 * r, w, ICE); y += 1.9 * r; }
  void hint(const std::string& t) { rest(); y += d.words(t, x, y, w, 1.08 * r, DIM) + .5 * r; }
  /** One of several, side by side; a new line when it is full. */
  bool small(const std::string& act, const std::string& t, bool on = false, bool hot = false, bool first = false) {
    const double tw = fonts.width("bold", t, 1.12 * r) + 1.6 * r, h = 2.15 * r; if (cx > x && cx + tw > x + w) rest(); line = maxd(line, h); const bool at = ui.spot(act, cx, y, tw, h, false, first);
    if (in(h)) { d.rect(cx, y, tw, h, hot ? HOT : on ? ICE : BUTTON); if (at) d.frame(cx, y, tw, h, .16 * r, hot || on ? HOT : ICE); d.text("bold", t, cx + tw / 2, y + h / 2, 1.12 * r, hot || on ? INK : ICE, Align::Centre); } cx += tw + .35 * r; return at;
  }
  void slide(const std::string& path, double v) {
    rest(); const Range& q = *rangeOf(path); const double h = 2 * r, lw = 11.5 * r, vw = 3.6 * r; if (in(h)) d.text("text", q.name, x, y + h / 2, 1.12 * r, ICE);
    ui.drag("set:" + path, x + lw, y, w - lw - vw, h, (v - q.lo) / (q.hi - q.lo)); if (in(h)) d.text("bold", brief(std::fabs(v) >= 10 ? std::round(v) : v) + q.unit, x + w, y + h / 2, 1.12 * r, ICE, Align::Right); y += h;
  }
  void tint(const std::string& path, const std::string& name, uint32_t v) {
    rest(); const double h = 2.9 * r, lw = 11.5 * r; const bool at = ui.spot("mix:" + path, x, y + .3 * r, lw - .6 * r, 2.3 * r); if (in(h)) { d.rect(x, y + .5 * r, 2.5 * r, 1.9 * r, DIM); d.rect(x + .12 * r, y + .62 * r, 2.26 * r, 1.66 * r, Colour::hex(v)); if (at) d.frame(x, y + .5 * r, 2.5 * r, 1.9 * r, .16 * r, ICE); d.fit("text", name, x + 3.1 * r, y + h / 2, 1.12 * r, lw - 3.4 * r, ICE); }
    std::vector<uint32_t> own; const auto put = [&own](uint32_t c) { if (own.size() < 18 && std::find(own.begin(), own.end(), c) == own.end()) own.push_back(c); }; for (const uint32_t c : { s.C().home.base, s.C().home.trim, s.C().home.line }) put(c); for (const uint32_t c : kTints) put(c);
    const double g = .2 * r, cw = (w - lw - 8 * g) / 9, ch = 1.15 * r; for (size_t i = 0; i < own.size(); i++) { const double px = x + lw + static_cast<double>(i % 9) * (cw + g), py = y + .2 * r + static_cast<double>(i / 9) * (ch + g); const bool on = ui.spot("is:" + path + ":" + std::to_string(own[i]), px, py, cw, ch); if (!in(h)) continue; d.rect(px, py, cw, ch, Colour::hex(own[i])); if (own[i] == v) d.frame(px, py, cw, ch, .14 * r, ICE); if (on) d.frame(px, py, cw, ch, .14 * r, HOT); }
    y += h; if (s.mixing != path) return; if (fromHsv(s.mixed) != v) s.mixed = toHsv(v);
    const Vec3 q = s.mixed; const char* const n[3] = { "Colour", "Strength", "Light" }; const double k[3] = { q.x, q.y, q.z };
    for (int i = 0; i < 3; i++) { const double bx = x + lw, bw = w - lw, bh = 1.9 * r; if (in(bh)) { d.text("text", n[i], x + 3.1 * r, y + bh / 2, 1.08 * r, DIM); for (int j = 0; j < 12; j++) { const auto at2 = [&](double t) { Vec3 z = q; z[i] = t; if (i == 0) { z.y = 1; z.z = 1; } return Colour::hex(fromHsv(z)); }; const Colour a = at2(j / 12.0), b = at2((j + 1) / 12.0); d.shade(bx + .5 * r + (bw - r) * j / 12, y + .1 * r, (bw - r) / 12, .5 * r, a, b, b, a); } } ui.drag("mixed:" + std::to_string(i) + ":" + path, bx, y + .5 * r, bw, bh - .4 * r, k[i]); y += bh + .3 * r; } y += .4 * r;
  }
  /** A box for letters. */
  void word(const std::string& path, const std::string& v, double bw = 0) {
    if (bw <= 0) { rest(); bw = w; } const double h = 2.6 * r, bx = cx; const bool at = ui.spot("word:" + path, bx, y, bw, h), here = s.focus == path;
    if (in(h)) { d.rect(bx, y, bw, h, here ? ICE : DIM); d.rect(bx + .12 * r, y + .12 * r, bw - .24 * r, h - .24 * r, Colour::hex(0x060b11)); if (at && !here) d.frame(bx, y, bw, h, .16 * r, ICE); const double tw = d.fit("bold", here ? s.typed : v, bx + .7 * r, y + h / 2, 1.3 * r, bw - 1.6 * r, ICE); if (here && std::fmod(s.t, 1.0) < .6) d.rect(bx + .8 * r + mind(tw, bw - 1.6 * r), y + .5 * r, .12 * r, h - r, HOT); } if (here) ui.typing = true;
    cx += bw + .6 * r; line = h;
  }
  /** Square pictures to choose from. */
  void pix(const std::string& act, bool on, const std::function<void(double, double, double)>& paint, int across = 7) {
    const double q = (w - (across - 1) * .35 * r) / across; if (cx > x && cx + q > x + w + 1) rest(); line = q; const bool at = ui.spot(act, cx, y, q, q); if (in(q)) { d.rect(cx, y, q, q, on ? Colour::hex(0x5d7488) : Colour::hex(0x1d2c3a)); paint(cx + .3 * r, y + .3 * r, q - .6 * r); if (at) d.frame(cx, y, q, q, .16 * r, ICE); } cx += q + .35 * r;
  }
  void shape(const MaskShape& q, double px, double py, double z) { d.sprite(std::string("shape ") + q.key, 1, px, py, z, z, [&q](Painter& p) { p.now = Affine::scale(p.width() / 200.0, p.width() / 200.0); p.fill(Path::parse(q.path), WHITE, true); }, ICE); }
  void logo(const OwnLogo& l, double px, double py, double z) { d.sprite("logo " + l.id, static_cast<uint64_t>(l.version) + 1, px, py, z, z, [&l](Painter& p) { if (!l.image.empty()) { const double W = p.width(), k = W / std::max(l.image.w, l.image.h); p.image(l.image, (W - l.image.w * k) / 2, (W - l.image.h * k) / 2, l.image.w * k, l.image.h * k); } }); }
};
std::string Studio::label(const Layer& l) const {
  if (l.kind == Layer::Text) return "\"" + l.what + "\""; if (l.kind == Layer::Crest) { const Club* t = &C(); for (const Club& q : clubs()) if (q.key == l.what) t = &q; return t->name + " crest"; }
  if (l.kind == Layer::Shape) { for (const MaskShape& q : maskShapes()) if (l.what == q.key) return q.name; return "Shape"; } for (const OwnLogo& q : wardrobe.logos) if (q.id == l.what) return q.name; return "Logo";
}
void Studio::paintPage(Pen& p) {
  Draw& d = p.d; const double r = p.r; p.head("Pattern"); const double q = (p.w - 3 * .4 * r) / 4, ph = q * 62 / 92, h = ph + 1.7 * r;
  for (int i = 0; i < kPatterns; i++) {
    const double x = p.x + (i % 4) * (q + .4 * r), y = p.y + (i / 4) * (h + .4 * r); const bool at = p.ui.spot("is:m.pattern:" + std::to_string(i), x, y, q, h, false, i == 0), on = i == mask.pattern; if (y + h <= p.ui.top || y >= p.ui.bottom) continue;
    d.rect(x, y, q, h, on ? ICE : Colour::hex(0x1d2c3a)); d.text("text", kPatternNames[i], x + q / 2, y + ph + .75 * r, r, on ? INK : ICE, Align::Centre); if (at) d.frame(x, y, q, h, .16 * r, on ? HOT : ICE);
    d.sprite("pattern " + std::to_string(i), thumbs + 1, x + .2 * r, y + .2 * r, q - .4 * r, ph - .2 * r, [this, i](Painter& t) { // a mask from the front quarter, wearing it
      Mask m = thumbMask; m.pattern = i; const int W = t.width(), H = W * 60 / 88; Image o(W, H); const double R = H * .47; parallelRows(H, [&](int a, int b) { for (int y0 = a; y0 < b; y0++) for (int x0 = 0; x0 < W; x0++) {
        const double nx = (x0 + .5 - W / 2.0) / (R * .92), ny = -(y0 + .5 - H / 2.0) / R, s = 1 - nx * nx - ny * ny; if (s < 0) continue; const double nz = std::sqrt(s), c = std::cos(.75), k = std::sin(.75), e = std::cos(.18), f = std::sin(.18), py = ny * e + nz * f, pz = -ny * f + nz * e; const Colour g = patternAt(m, unit({ nx * c + pz * k, py, -nx * k + pz * c }), .03);
        const double l = .45 + .6 * maxd(0, nx * -.35 + ny * .55 + nz * .76); uint8_t* z = o.at(x0, y0); const float v[3] = { g.r, g.g, g.b }; for (int n = 0; n < 3; n++) z[n] = static_cast<uint8_t>(sat(v[n] * l) * 255); z[3] = static_cast<uint8_t>(255 * sat(s * R * .5)); } }); t.image(o, 0, 0, W, H); });
  }
  p.y += (kPatterns / 4) * (h + .4 * r) + .3 * r; p.slide("m.scale", mask.scale);
  p.tint("m.colours.0", "Main colour", mask.colours[0]); p.tint("m.colours.1", "Second colour", mask.colours[1]); p.tint("m.colours.2", "Lines", mask.colours[2]); p.tint("m.cage", "Cage", mask.cage);
  p.head("Shape of the cage"); for (const Choice& c : kWires) p.small(std::string("is:m.wires:") + c.key, c.name, mask.wires == c.key); p.head("Finish"); for (const Finish& f : kFinishes) p.small(std::string("is:m.finish:") + f.key, f.name, mask.finish == f.key);
  p.gap(1); p.small("surprise", "Surprise me"); p.small("twin", saidT > 0 && said == "twin" ? "Done" : "Give it to " + C().G[1 - goalie].last + " too"); p.rest();
}
void Studio::layersPage(Pen& p) {
  Draw& d = p.d; const double r = p.r; { // what can be added
    const double q = (p.w - 4 * .4 * r) / 5, h = 5.4 * r; int i = 0; const auto big = [&](const std::string& act, const std::string& t, const std::function<void(double, double, double)>& paint) { const double x = p.x + i++ * (q + .4 * r); const bool at = p.ui.spot(act, x, p.y, q, h, false, i == 1); if (!p.in(h)) return; d.rect(x, p.y, q, h, Colour::hex(0x1d2c3a)); paint(x + q / 2, p.y + 2 * r, 3.2 * r); d.text("text", t, x + q / 2, p.y + 4.5 * r, 1.08 * r, ICE, Align::Centre); if (at) d.frame(x, p.y, q, h, .16 * r, ICE); };
    const auto letters = [&](const std::string& t) { return [&d, t, r](double x, double y, double) { d.text("heavy", t, x, y, 2.3 * r, ICE, Align::Centre); }; };
    big("add:crest", "Crest", [&](double x, double y, double z) { crestAt(d, C(), C().home, x - z / 2, y - z / 2, z); }); big("add:text", "Word", letters("Aa")); big("add:num", "Number", letters(std::to_string(C().G[goalie].number)));
    big("add:shape", "Shape", [&](double x, double y, double z) { p.shape(maskShapes()[0], x - z / 2, y - z / 2, z); }); if (wardrobe.logos.empty()) big("tab:draw", "Own logo", letters("+")); else big("add:logo", "Own logo", [&](double x, double y, double z) { p.logo(wardrobe.logos.back(), x - z / 2, y - z / 2, z); }); p.y += h + .7 * r;
  }
  p.hint("Drag a crest or word on the mask to move it. The list is in order: the top one lies over the rest."); const int n = static_cast<int>(mask.layers.size());
  for (int i = n - 1; i >= 0; i--) {
    const Layer& l = mask.layers[static_cast<size_t>(i)]; const double h = 2.2 * r; const bool on = i == sel; double x = p.x + p.w; const std::string k = std::to_string(i); const Colour ink = on ? INK : ICE; if (on && p.in(h)) d.rect(p.x, p.y, p.w, h, ICE);
    const auto side2 = [&](const std::string& act, const char* t, bool can) { const double w2 = fonts.width("bold", t, 1.02 * r) + 1.1 * r; x -= w2; if (!can) { if (p.in(h)) d.text("bold", t, x + w2 / 2, p.y + h / 2, 1.02 * r, ink.fade(.3), Align::Centre); return; } const bool at = p.ui.spot(act, x, p.y, w2, h); if (p.in(h)) { d.text("bold", t, x + w2 / 2, p.y + h / 2, 1.02 * r, ink, Align::Centre); if (at) d.frame(x, p.y, w2, h, .14 * r, HOT); } };
    side2("drop:" + k, "Remove", true); side2("hide:" + k, l.hidden ? "Show" : "Hide", true); side2("down:" + k, "Down", i > 0); side2("up:" + k, "Up", i < n - 1); const bool at = p.ui.spot("sel:" + k, p.x, p.y, x - p.x, h);
    if (p.in(h)) { d.fit("bold", label(l), p.x + .6 * r, p.y + h / 2, 1.12 * r, x - p.x - r, l.hidden ? ink.fade(.45) : ink); if (at) d.frame(p.x, p.y, x - p.x, h, .14 * r, HOT); d.rect(p.x, p.y + h, p.w, maxd(1, .05 * r), LINE); } p.y += h + .1 * r;
  }
  if (!n) p.hint("Nothing on it yet. Add something above."); const Layer* q = layer(); if (!q) return; const Layer& l = *q; p.head(label(l));
  if (l.kind == Layer::Text) { p.word("l.what", l.what); p.rest(); for (const Choice& c : kLetters) p.small(std::string("is:l.font:") + c.key, c.name, l.font == c.key); p.rest(); p.tint("l.colour", "Letters", l.colour); p.tint("l.edge", "Outline", l.edge); p.slide("l.bend", l.bend); }
  else if (l.kind == Layer::Crest) { for (const Club& c : clubs()) p.pix("is:l.what:" + c.key, l.what == c.key, [&](double x, double y, double z) { crestAt(d, c, c.home, x, y, z); }); p.rest(); }
  else if (l.kind == Layer::Shape) { for (const MaskShape& c : maskShapes()) p.pix(std::string("is:l.what:") + c.key, l.what == c.key, [&](double x, double y, double z) { p.shape(c, x, y, z); }); p.rest(); p.tint("l.colour", "Colour", l.colour); p.tint("l.edge", "Outline", l.edge); }
  else { for (const OwnLogo& c : wardrobe.logos) p.pix("is:l.what:" + c.id, l.what == c.id, [&](double x, double y, double z) { p.logo(c, x, y, z); }); p.rest(); }
  p.slide("l.size", l.size); p.slide("l.wide", l.wide); p.slide("l.turn", l.turn); p.slide("l.a", l.a); p.slide("l.e", l.e); p.slide("l.alpha", l.alpha);
  p.gap(.5); p.small("flip:both", l.both ? "On both sides" : "On one side", l.both); p.small("flip:flip", "Mirror it", l.flip); if (l.kind == Layer::Text || l.kind == Layer::Shape) p.small("flip:edge", l.outlined ? "No outline" : "Add the outline"); p.small("double", "Double it"); p.rest();
}
void Studio::drawPage(Pen& p) {
  Draw& d = p.d; const double r = p.r, tw = 8.4 * r, q = p.w - tw - .6 * r; const double bx = p.x, by = p.y;
  if (p.in(q)) { const int n = 16; const double z = q / n; for (int j = 0; j < n; j++) for (int i = 0; i < n; i++) d.rect(bx + i * z, by + j * z, z + .5, z + .5, (i + j) % 2 ? Colour::hex(0xd9dee2) : Colour::hex(0xf4f6f7)); d.sprite("board", static_cast<uint64_t>(board.version) + 1, bx, by, q, q, [this](Painter& t) { t.image(board.seen(), 0, 0, t.width(), t.width()); }); }
  if (p.ui.spot("board", bx, by, q, q)) d.frame(bx, by, q, q, .1 * r, ICE); const P2 at{ (p.ui.pointer.x - bx) / q * Board::kSize, (p.ui.pointer.y - by) / q * Board::kSize };
  if (p.ui.holding("board")) { if (!drawing) { drawing = true; focus.clear(); board.press(at); } else board.move(at); } else if (drawing) { drawing = false; board.lift(); }
  if (at.x > 0 && at.y > 0 && at.x < Board::kSize && at.y < Board::kSize && board.tool != "fill") d.ring(p.ui.pointer.x, p.ui.pointer.y, maxd(2, board.size / Board::kSize * q / 2), 1.5, Colour(.1f, .1f, .1f, .8f)); // how wide the brush is
  double y = by; const auto tool = [&](const std::string& act, const char* t, bool on, bool first = false) { const double x = bx + q + .6 * r, h = 2.15 * r; const bool hot = p.ui.spot(act, x, y, tw, h, false, first); if (y + h > p.ui.top && y < p.ui.bottom) { d.rect(x, y, tw, h, on ? ICE : BUTTON); d.text("bold", t, x + tw / 2, y + h / 2, 1.12 * r, on ? INK : ICE, Align::Centre); if (hot) d.frame(x, y, tw, h, .16 * r, on ? HOT : ICE); } y += h + .3 * r; };
  static const char* const T[][2] = { { "brush", "Brush" }, { "line", "Line" }, { "box", "Box" }, { "oval", "Oval" }, { "fill", "Fill" }, { "rub", "Rubber" } }; for (const auto& t : T) tool(std::string("tool:") + t[0], t[1], board.tool == t[0], std::strcmp(t[0], "brush") == 0); tool("tool:mirror", "Both halves", board.mirror); tool("board:undo", "Undo stroke", false); tool("board:clear", "Clear", false);
  p.y += maxd(q, y - by) + .6 * r; p.slide("b.size", board.size); p.tint("b.colour", "Colour", board.colour); p.gap(.6);
  p.small("board:files", "Bring in a picture", files); p.small("board:cut", "Clear its background"); p.small("board:crest", "Start from the " + C().name + " crest"); p.rest();
  if (files) { p.hint("Put pictures (PNG or JPG) in the game's Logos folder, then choose one here."); p.small("board:folder", "Open the folder"); p.small("board:look", "Look again"); p.rest(); if (found.empty()) p.hint("No pictures in it yet."); for (size_t i = 0; i < found.size() && i < 24; i++) p.small("bring:" + std::to_string(i), found[i]); p.rest(); }
  p.gap(.3); p.word("b.name", board.name); p.rest(); p.small("board:mask", saidT > 0 && said == "blank" ? "Draw something first" : "Put it on the mask", false, true); p.small("board:crestof", "Make it the " + C().name + " crest"); p.rest(); if (wardrobe.logos.empty()) return;
  p.head("Your logos"); for (const OwnLogo& l : wardrobe.logos) { const double h = 3.2 * r; if (p.in(h)) { p.logo(l, p.x + .3 * r, p.y + .2 * r, 2.8 * r); d.fit("bold", l.name, p.x + 3.8 * r, p.y + h / 2, 1.15 * r, p.w - 15 * r, l.id == board.id ? HOT : ICE); d.rect(p.x, p.y + h, p.w, maxd(1, .05 * r), LINE); } const double y0 = p.y; p.y += .5 * r; p.cx = p.x + p.w - 10.4 * r; p.small("logo:edit:" + l.id, "Edit"); p.small("logo:drop:" + l.id, "Delete"); p.cx = p.x; p.line = 0; p.y = y0 + h + .3 * r; }
}
void Studio::gearPage(Pen& p) {
  std::map<std::string, uint32_t> c = gearColours(kit(), true); for (const auto& [k, v] : gear.parts) c[k] = v; const std::string design = gear.design.empty() ? Wardrobe::bornDesign(club, goalie) : gear.design; const auto part = [&](const char* k, const char* n) { p.tint(std::string("g.") + k, n, c.count(k) ? c[k] : c["pad"]); };
  p.head("Paint job"); for (const Choice& q : kPads) p.small(std::string("is:g.design:") + q.key, q.name, design == q.key, false, q.key == std::string("bands")); p.rest(); part("pad", "Leather"); if (design != "plain") part("padA", design == "blade" ? "Blade" : design == "sweep" ? "First stripe" : "Band");
  if (design == "blade" || design == "sweep") part("padB", design == "sweep" ? "Second stripe" : "Edge of the blade"); else if (design == "bands") part("padCut", "Slashes"); p.head("Blocker and catching glove"); part("palm", "Palm and pocket"); part("lace", "Laces and net"); part("glove", "Blocker hand"); part("gloveAccent", "Its trim");
  p.head("Straps and skates"); part("strap", "Straps"); part("holder", "Blade holders"); p.gap(.8); p.small("match", "Match the mask"); p.small("plain", "As the club wears them"); p.rest();
}
void Studio::clubPage(Pen& p) {
  Draw& d = p.d; const double r = p.r; const Club& t = C(); const Kit& k = kit(); const double a = (p.w - 5.6 * r - 1.2 * r) / 2; if (p.in(4 * r)) { d.text("text", "City", p.x, p.y + .7 * r, 1.08 * r, DIM); d.text("text", "Name", p.x + a + .6 * r, p.y + .7 * r, 1.08 * r, DIM); d.text("text", "Short", p.x + 2 * a + 1.2 * r, p.y + .7 * r, 1.08 * r, DIM); }
  p.y += 1.6 * r; p.word("c.city", t.city, a); p.word("c.name", t.name, a); p.word("c.id", t.id, 5.6 * r); p.rest(); p.head("Crest");
  for (const Club& q : wardrobe.born()) p.pix("is:c.crest:" + q.crest, t.crest == q.crest, [&](double x, double y, double z) { Club own = q; crestAt(d, own, k, x, y, z); });
  for (const OwnLogo& q : wardrobe.logos) p.pix("is:c.crest:own:" + q.id, t.crest == "own:" + q.id, [&](double x, double y, double z) { p.logo(q, x, y, z); }); p.pix("tab:draw", false, [&](double x, double y, double z) { d.text("heavy", "+", x + z / 2, y + z / 2, 2.2 * r, ICE, Align::Centre); });
  p.head("Colours"); p.small("is:s.side:0", "Home", side == 0); p.small("is:s.side:1", "Away", side == 1); p.rest(); static const char* const N[][2] = { { "base", "Jersey" }, { "trim", "Stripes" }, { "line", "Thin lines" }, { "number", "Numbers" }, { "pants", "Pants" }, { "helmet", "Helmets" }, { "gloves", "Gloves" } };
  for (const auto& q : N) p.tint(std::string("k.") + q[0], q[1], *kitPart(const_cast<Kit&>(k), q[0])); p.gap(.8); p.small("club:reset", "The " + wardrobe.born()[static_cast<size_t>(club)].name + " as they came"); p.rest();
}
void Studio::words(Ui& ui) {
  Draw& d = ui.d; const double r = d.rem, W = mind(38 * r, d.W * .56), x = d.W - W, pad = 1.5 * r; wide = d.W; high = d.H; room = W / d.W;
  d.shade(d.W * .4, 0, x - d.W * .4, d.H, { 0, 0, 0, 0 }, Colour::hex(0x04080d, .5), Colour::hex(0x04080d, .5), { 0, 0, 0, 0 }); d.rect(x, 0, W, d.H, Colour::hex(0x0c141d, .97));
  // the head of the page
  d.text("slant", "Mask studio", x + pad, 2.2 * r, 2.3 * r, ICE); const double iw = W - 2 * pad, q = (iw - .8 * r) / 3.25, y = 3.9 * r, bh = 3 * r; { const Club& t = C(); const Colour c = Colour::hex(strong(t.home)); const bool at = ui.spot("club", x + pad, y, q * 1.25, bh, true); const Colour ink = lum(strong(t.home)) > .5 ? INK : WHITE; d.rect(x + pad, y, q * 1.25, bh, c); crestAt(d, t, t.home, x + pad + 1.5 * r, y + .3 * r, 2.4 * r); d.text("bold", "\xE2\x80\xB9", x + pad + .8 * r, y + bh / 2, 1.5 * r, ink, Align::Centre); d.text("bold", "\xE2\x80\xBA", x + pad + q * 1.25 - .8 * r, y + bh / 2, 1.5 * r, ink, Align::Centre); d.fit("bold", t.name, x + pad + 4.3 * r, y + bh / 2, 1.2 * r, q * 1.25 - 5.9 * r, ink); if (at) d.frame(x + pad, y, q * 1.25, bh, .18 * r, ICE); }
  for (int i = 0; i < 2; i++) { const PlayerInfo& g = C().G[i]; const double bx = x + pad + q * 1.25 + .4 * r + i * (q + .4 * r); const bool at = ui.spot("goalie:" + std::to_string(i), bx, y, q, bh), on = i == goalie; d.rect(bx, y, q, bh, on ? ICE : Colour::hex(0x1d2c3a)); const double nw = d.text("text", std::to_string(g.number), bx + .7 * r, y + bh / 2, 1.2 * r, on ? Colour::hex(0x40566a) : DIM); d.fit("bold", g.last, bx + 1.2 * r + nw, y + bh / 2, 1.2 * r, q - nw - 1.8 * r, on ? INK : ICE); if (at) d.frame(bx, y, q, bh, .16 * r, on ? HOT : ICE); }
  static const char* const T[][2] = { { "paint", "Paint" }, { "layers", "Crests and words" }, { "draw", "Draw a logo" }, { "gear", "Pads and gloves" }, { "club", "Club" } }; double total = 0; for (const auto& t : T) total += fonts.width("bold", t[1], 1.14 * r); const double extra = maxd(0, (iw - total) / 5), ty = 7.7 * r, th = 2.4 * r; double tx = x + pad;
  for (const auto& t : T) { const double tw = fonts.width("bold", t[1], 1.14 * r) + extra; const bool at = ui.spot(std::string("tab:") + t[0], tx, ty, tw, th), on = tab == t[0]; if (on) d.rect(tx, ty, tw, th, ICE); d.text("bold", t[1], tx + tw / 2, ty + th / 2, 1.14 * r, on ? INK : ICE, Align::Centre); if (at) d.frame(tx, ty, tw, th, .14 * r, HOT); tx += tw; } d.rect(x + pad, ty + th, iw, .16 * r, ICE);
  // its middle, which scrolls
  const double top = ty + th + .5 * r, fy = d.H - 4 * r; if (tab != wasTab) { wasTab = tab; ui.scroll = 0; } ui.top = top; ui.bottom = fy; d.clipTo(x, top, W, fy - top); Pen p(*this, ui, x + pad, top + .5 * r - ui.scroll, iw - .4 * r); const double from = p.y;
  if (tab == "paint") paintPage(p); else if (tab == "layers") layersPage(p); else if (tab == "draw") drawPage(p); else if (tab == "gear") gearPage(p); else clubPage(p); p.rest(); ui.scrollMost = maxd(0, p.y - from + 1.4 * r - (fy - top)); ui.top = -1e9; ui.bottom = 1e9; d.clipOff();
  if (ui.scrollMost > 0) { const double all = ui.scrollMost + fy - top, bh2 = (fy - top) * (fy - top) / all; d.round(x + W - .55 * r, top + (fy - top - bh2) * ui.scroll / ui.scrollMost, .3 * r, bh2, .15 * r, Colour::hex(0x3b4f62)); }
  // its foot
  d.rect(x, fy, W, 4 * r, Colour::hex(0x0a1119)); double fx = x + pad; const auto foot = [&](const std::string& act, const std::string& t, bool hot, bool can) { const double tw = fonts.width("bold", t, 1.2 * r) + 2 * r, y2 = fy + .8 * r, h2 = 2.4 * r; if (can) { const bool at = ui.spot(act, fx, y2, tw, h2); d.rect(fx, y2, tw, h2, hot ? HOT : BUTTON); if (at) d.frame(fx, y2, tw, h2, .16 * r, ICE); } else d.rect(fx, y2, tw, h2, BUTTON.fade(.35)); d.text("bold", t, fx + tw / 2, y2 + h2 / 2, 1.2 * r, (hot ? INK : ICE).fade(can ? 1 : .35), Align::Centre); fx += tw + .4 * r; };
  foot("undo", "Undo", false, !undo.empty()); foot("born", "As it came", false, true); const std::string play = "Play with " + C().G[goalie].last; fx = x + W - pad - fonts.width("bold", play, 1.2 * r) - fonts.width("bold", "Done", 1.2 * r) - 4.4 * r; foot("start:setup", play, false, true); foot("back", "Done", true, true);
  { double bx = 1.6 * r; const double by = d.H - 3.6 * r; for (const char* const a : { "turn:-", "turn:+" }) { const bool at = ui.spot(a, bx, by, 2.4 * r, 2.2 * r); d.rect(bx, by, 2.4 * r, 2.2 * r, Colour::hex(0x0a1119, .7)); d.text("bold", a[5] == '-' ? "\xE2\x80\xB9" : "\xE2\x80\xBA", bx + 1.2 * r, by + 1.05 * r, 1.6 * r, ICE, Align::Centre); if (at) d.frame(bx, by, 2.4 * r, 2.2 * r, .14 * r, ICE); bx += 2.8 * r; } d.text("text", "Drag to turn, wheel to come closer", bx + .4 * r, by + 1.1 * r, 1.12 * r, ICE); }
  turnOrMove(ui, x);
}

// ---- changing things ------------------------------------------------------------------------------------------------
Studio::Studio(Show& of) : show(of) {
  const Settings& v = show.settings; club = v.num(v.num("side") ? "away" : "home"); goalie = v.num("goalie"); dice = Random(show.now() * 997 + 3); show.fitting = Fitting(); show.fitting.on = true; load();
}
void Studio::load() { mask = wardrobe.maskOf(club, goalie); gear = wardrobe.gearOf(club, goalie); sel = std::clamp(sel, 0, std::max(0, static_cast<int>(mask.layers.size()) - 1)); thumbMask = mask; thumbs++; mixing.clear(); cast(); }
/** Bring out the goalie, and the two who stand beside him on the club's page, in what they wear now. */
void Studio::cast() {
  recastIn = 0; MatchOptions o; o.clubs[side] = club; o.clubs[1 - side] = (club + 1) % static_cast<int>(clubs().size()); o.goalies[side] = goalie; o.seed = 5; o.injuries = false; wardrobe.setGear(club, goalie, gear); show.lineUp(o);
  Fitting& f = show.fitting; f.goalie = side * 100 + C().G[goalie].number; f.cast = { f.goalie, side * 100 + C().F[0][1].number, side * 100 + C().D[0][0].number }; dirty = true;
}
void Studio::remember(const std::string& name) {
  if (name == lastEdit && t - lastAt < 0.9) { lastAt = t; return; } lastEdit = name; lastAt = t; const auto f = wardrobe.changes.find(C().key); undo.push_back({ club, goalie, mask, gear, f == wardrobe.changes.end() ? ClubChange() : f->second }); if (undo.size() > 60) undo.erase(undo.begin());
}
/** Turn, so that a layer faces the camera. */
void Studio::face(const Layer& l) { double a = l.a * D; if (l.both && std::fabs(a) > 0.1) { const double o = std::fabs(wrap(a + yaw)), q = std::fabs(wrap(-a + yaw)); if (q < o) a = -a; } yaw0 = -a * 0.92; pitch0 = clampd(l.e * D * 0.8, -0.35, 1.1); }
void Studio::add(Layer l) { remember("add" + std::to_string(mask.layers.size())); face(l); mask.layers.push_back(std::move(l)); sel = static_cast<int>(mask.layers.size()) - 1; tab = "layers"; touch(); }
double* Studio::number(const std::string& p) {
  if (p == "m.scale") return &mask.scale; if (p == "b.size") return &board.size; Layer* l = starts(p, "l.") ? layer() : nullptr; if (!l) return nullptr; const std::string k = p.substr(2);
  return k == "bend" ? &l->bend : k == "size" ? &l->size : k == "wide" ? &l->wide : k == "turn" ? &l->turn : k == "a" ? &l->a : k == "e" ? &l->e : k == "alpha" ? &l->alpha : nullptr;
}
uint32_t* Studio::colour(const std::string& p) {
  if (starts(p, "m.colours.")) return &mask.colours[p.back() - '0']; if (p == "m.cage") return &mask.cage; if (p == "b.colour") return &board.colour; if (p == "l.colour" || p == "l.edge") { Layer* l = layer(); return !l ? nullptr : p == "l.edge" ? &l->edge : &l->colour; }
  if (starts(p, "g.") && p != "g.design") return &gear.parts[p.substr(2)]; if (starts(p, "k.")) { ClubChange& c = wardrobe.changes[C().key]; return &(side ? c.away : c.home)[p.substr(2)]; } return nullptr;
}
std::string* Studio::word(const std::string& p) {
  if (p == "m.wires") return &mask.wires; if (p == "m.finish") return &mask.finish; if (p == "g.design") return &gear.design; if (p == "b.name") return &board.name; if (starts(p, "l.")) { Layer* l = layer(); return !l ? nullptr : p == "l.font" ? &l->font : &l->what; }
  if (starts(p, "c.")) { ClubChange& c = wardrobe.changes[C().key]; const std::string k = p.substr(2); return k == "city" ? &c.city : k == "name" ? &c.name : k == "id" ? &c.id : &c.crest; } return nullptr;
}
void Studio::regear() { wardrobe.setMask(club, goalie, mask); wardrobe.setGear(club, goalie, gear); show.fitting.gear++; }
void Studio::put(const std::string& path, const std::string& to) {
  if (path == "s.side") { side = to == "1"; cast(); return; } const bool ofClub = path[0] == 'k' || path[0] == 'c', born = ofClub && mask == Wardrobe::bornMask(club, goalie); if (path[0] != 'b') remember(path);
  if (path == "m.pattern") mask.pattern = std::clamp(std::atoi(to.c_str()), 0, kPatterns - 1); else if (double* n = number(path)) { const Range* r = rangeOf(path); *n = std::atof(to.c_str()); if (r) *n = clampd(*n, r->lo, r->hi); }
  else if (uint32_t* c = colour(path)) *c = static_cast<uint32_t>(std::strtoul(to.c_str(), nullptr, 10)) & 0xffffff; else if (std::string* s = word(path)) *s = path == "c.id" ? upTo(to) : to;
  if (path[0] == 'b') return; if (path == "m.cage") regear(); if (starts(path, "m.colours") || path == "m.scale") thumbIn = 0.2; if (path[0] == 'g') regear();
  if (path == "k.trim") for (const char* const k : { "k.stripe", "k.gloveTrim", "k.edge" }) *colour(k) = *colour(path);
  if (ofClub) { wardrobe.dress(); if (born) { mask = Wardrobe::bornMask(club, goalie); thumbIn = 0.2; } if (path[0] == 'k') recastIn = 0.22; else if (path == "c.crest") recastIn = 0.05; } touch();
}
void Studio::keepLogo(const OwnLogo& l) { if (show.keep) show.keep("logo-" + l.id, toText(encodeQoi(l.image))); }
std::string Studio::saveLogo() {
  Image m = board.trimmed(); if (m.empty()) return ""; for (OwnLogo& l : wardrobe.logos) if (l.id == board.id) { l.name = board.name; l.image = std::move(m); l.version++; keepLogo(l); return l.id; } const OwnLogo& l = wardrobe.addLogo(board.name, m); board.id = l.id; keepLogo(l); return l.id;
}
void Studio::flush() { saveIn = 0; wardrobe.setMask(club, goalie, mask); wardrobe.setGear(club, goalie, gear); if (show.keep) show.keep("wardrobe", wardrobe.save()); }
void Studio::close() { flush(); wardrobe.dress(); show.fitting = Fitting(); }

void Studio::type(const std::string& letters) {
  if (focus.empty()) return; const size_t most = focus == "c.id" ? 3 : focus == "c.name" ? 14 : focus == "c.city" ? 16 : 24; for (const char c : letters) { if (c == '\b') { while (!typed.empty() && (typed.back() & 0xc0) == 0x80) typed.pop_back(); if (!typed.empty()) typed.pop_back(); } else if (typed.size() < most) typed += c; } put(focus, typed);
}

bool Studio::act(const Ui::Event& e) {
  const std::string& a = e.act; std::vector<std::string> p; { size_t from = 0; while (p.size() < 2) { const size_t c = a.find(':', from); if (c == std::string::npos) break; p.push_back(a.substr(from, c - from)); from = c + 1; } p.push_back(a.substr(from)); } const std::string& v = p[0]; const std::string x = p.size() > 1 ? p[1] : "", y = p.size() > 2 ? p[2] : ""; const int n = std::atoi(x.c_str());
  if (v != "word") focus.clear(); const auto once = [&](const char* s) { remember(s + std::to_string(undo.size())); };
  if (v == "word") { if (x == "done") focus.clear(); else { focus = x; const std::string* s = starts(x, "c.") ? nullptr : word(x); const Club& c = C(); typed = s ? *s : x == "c.city" ? c.city : x == "c.name" ? c.name : c.id; } return true; }
  if (v == "is") { put(x, y); return true; }
  if (v == "set") { const Range* r = rangeOf(x); const double* now = number(x); if (!r || !now || e.way == 0) return true; double to = e.way == 2 ? r->lo + (r->hi - r->lo) * e.value : *now + e.way * r->step * (x == "l.turn" || x == "l.a" || x == "l.e" ? 5 : 1); to = clampd(std::round(to / r->step) * r->step, r->lo, r->hi); if (to != *now) put(x, brief(to)); return true; }
  if (v == "mix") { mixing = mixing == x ? "" : x; return true; }
  if (v == "mixed") { if (e.way == 0) return true; double* k = &mixed[n]; *k = e.way == 2 ? e.value : sat(*k + e.way * .04); put(y, std::to_string(fromHsv(mixed))); return true; }
  if (v == "board" && x.empty()) return true; // the pointer draws on it, see drawPage
  if (v == "tab") { tab = x; zoom0 = 1; mixing.clear(); if (x == "gear" || x == "club") { yaw0 = x == "club" ? 0.15 : 0.35; pitch0 = 0.05; } else pitch0 = 0.06; return true; }
  if (v == "turn") { yaw0 += x == "+" ? 0.5 : -0.5; return true; }
  if (a == "club") { flush(); const int all = static_cast<int>(clubs().size()); club = (club + (e.way ? e.way : 1) + all) % all; sel = 0; load(); return true; }
  if (v == "goalie") { flush(); goalie = n; sel = 0; load(); return true; }
  if (v == "add") {
    const Kit& k = C().home; const bool dark = lum(k.base) < 0.4; Layer l; l.a = clampd(std::round(-yaw / D), -180, 180); l.e = 10; l.both = false; l.size = 26; if (std::fabs(l.a) > 30 && std::fabs(l.a) < 150) { l.a = std::fabs(l.a); l.both = true; } l.colour = k.line; l.edge = dark ? k.trim : k.base;
    if (x == "crest") l.what = C().key; else if (x == "text") { l.kind = Layer::Text; l.what = upTo(C().name); l.font = "slant"; l.size = 30; l.a = 0; l.e = 40; l.both = false; } else if (x == "num") { l.kind = Layer::Text; l.what = std::to_string(C().G[goalie].number); l.font = "block"; } else if (x == "shape") { l.kind = Layer::Shape; l.what = maskShapes()[0].key; } else if (!wardrobe.logos.empty()) { l.kind = Layer::Logo; l.what = wardrobe.logos.back().id; } add(l); return true;
  }
  const int count = static_cast<int>(mask.layers.size()); if (v == "sel") { sel = std::clamp(n, 0, std::max(0, count - 1)); if (const Layer* l = layer()) face(*l); return true; }
  if (v == "up" || v == "down") { const int j = v == "up" ? n + 1 : n - 1; if (n >= 0 && n < count && j >= 0 && j < count) { once("order"); std::swap(mask.layers[static_cast<size_t>(n)], mask.layers[static_cast<size_t>(j)]); if (sel == n) sel = j; else if (sel == j) sel = n; touch(); } return true; }
  if (v == "hide") { if (n >= 0 && n < count) { once("hide"); bool& q = mask.layers[static_cast<size_t>(n)].hidden; q = !q; touch(); } return true; }
  if (v == "drop") { if (n >= 0 && n < count) { once("drop"); mask.layers.erase(mask.layers.begin() + n); sel = std::clamp(sel > n ? sel - 1 : sel, 0, std::max(0, count - 2)); touch(); } return true; }
  if (v == "flip") { if (Layer* l = layer()) { once("flip"); bool& q = x == "edge" ? l->outlined : x == "both" ? l->both : l->flip; q = !q; touch(); } return true; }
  if (a == "double") { if (const Layer* l = layer()) { Layer c = *l; c.e = clampd(c.e + 18, -80, 85); add(c); } return true; }
  if (a == "surprise") {
    once("surprise"); const Kit& k = dice.next() < 0.6 ? C().home : C().away; const uint32_t pool[] = { k.base, k.trim, k.line, C().home.base, 0x0c0d0f, 0xffffff, kTints[dice.index(std::size(kTints))] }; std::vector<uint32_t> c;
    while (c.size() < 3) { const uint32_t q = pool[dice.index(std::size(pool))]; bool close = false; for (const uint32_t z : c) close = close || std::fabs(lum(z) - lum(q)) < 0.07; if (!close || dice.next() < 0.02) c.push_back(q); }
    mask.pattern = 1 + dice.index(kPatterns - 1); mask.scale = std::round(dice.range(0.7, 1.4) * 20) / 20; for (size_t i = 0; i < 3; i++) mask.colours[i] = c[i]; mask.finish = kFinishes[static_cast<size_t>(dice.index(kFinishes.size()))].key; const uint32_t cages[] = { 0xd5dbe0, 0x20242a, 0xffffff, 0xd9a92c, c[1] }; mask.cage = cages[dice.index(5)]; thumbIn = 0.05; regear(); touch(); return true;
  }
  if (a == "twin") { wardrobe.setMask(club, 1 - goalie, mask); saveIn = 0.1; said = "twin"; saidT = 1.6; return true; }
  if (a == "match") { once("match"); auto& g = gear.parts; g["pad"] = g["glove"] = mask.colours[0]; g["padA"] = g["gloveAccent"] = mask.colours[1]; g["padB"] = g["padCut"] = mask.colours[2]; regear(); touch(); return true; }
  if (a == "plain") { once("plain"); gear = GoalieGear(); regear(); touch(); return true; }
  if (a == "born") { once("born"); mask = Wardrobe::bornMask(club, goalie); gear = GoalieGear(); sel = 0; thumbIn = 0.05; regear(); touch(); return true; }
  if (a == "club:reset") { once("reset"); const bool born = mask == Wardrobe::bornMask(club, goalie); wardrobe.changes.erase(C().key); wardrobe.dress(); if (born) mask = Wardrobe::bornMask(club, goalie); recastIn = 0.02; thumbIn = 0.05; touch(); return true; }
  if (a == "undo") { if (undo.empty()) return true; const Before u = undo.back(); undo.pop_back(); lastEdit.clear(); if (u.club != club || u.goalie != goalie) flush(); club = u.club; goalie = u.goalie; if (u.change == ClubChange()) wardrobe.changes.erase(C().key); else wardrobe.changes[C().key] = u.change; wardrobe.dress(); wardrobe.setMask(club, goalie, u.mask); wardrobe.setGear(club, goalie, u.gear); load(); touch(); return true; }
  if (v == "tool") { if (x == "mirror") board.mirror = !board.mirror; else board.tool = x; return true; }
  if (v == "bring") { Image m; if (n >= 0 && n < static_cast<int>(found.size()) && show.open && show.open(found[static_cast<size_t>(n)], m)) { board.bring(m); const std::string& f = found[static_cast<size_t>(n)]; board.name = f.substr(0, std::min<size_t>(24, f.rfind('.'))); files = false; } return true; }
  if (v == "board") {
    if (x == "undo") board.undo(); else if (x == "clear") board.wipe(); else if (x == "cut") board.cutOut(); else if (x == "crest") { board.remember(); Image m(BS, BS); Painter q(m); drawCrest(q, C().crest, C().home, BS / 2, BS / 2, 240); board.picture = std::move(m); board.id.clear(); board.version++; }
    else if (x == "files" || x == "look") { files = x == "look" || !files; if (files && show.pictures) found = show.pictures(); } else if (x == "folder") { if (show.browse) show.browse(); }
    else {
      const std::string id = saveLogo(); if (id.empty()) { said = "blank"; saidT = 1.6; return true; } dirty = true; saveIn = 0.1; if (x == "crestof") { put("c.crest", "own:" + id); tab = "club"; yaw0 = 0.15; return true; }
      for (int i = 0; i < count; i++) { const Layer& l = mask.layers[static_cast<size_t>(i)]; if (l.kind == Layer::Logo && l.what == id) { sel = i; tab = "layers"; face(l); return true; } } Layer l; l.kind = Layer::Logo; l.what = id; l.size = 30; add(l);
    }
    return true;
  }
  if (v == "logo") {
    if (x == "edit") { for (const OwnLogo& l : wardrobe.logos) if (l.id == y) { const std::string name = l.name; board.bring(l.image); board.id = y; board.name = name; } }
    else { wardrobe.dropLogo(y); if (show.keep) show.keep("logo-" + y, ""); std::erase_if(mask.layers, [&y](const Layer& l) { return l.kind == Layer::Logo && l.what == y; }); if (board.id == y) board.id.clear(); sel = 0; wardrobe.dress(); recastIn = 0.02; touch(); } return true;
  }
  if (a == "start:setup") { Settings& s = show.settings; s.set("home", club); if (s.num("away") == club) s.set("away", (club + 1) % static_cast<int>(clubs().size())); s.set("side", 0); s.set("goalie", goalie); show.saveSettings(); close(); }
  return false;
}

// ---- the goalie beside the page ----------------------------------------------------------------------------------------
std::optional<Vec3> Studio::touchAt(double x, double y, double W, double H) const {
  const Vec3 f = unit(shot.at - shot.p), r = unit(cross(f, shot.up)), u = cross(r, f); const double k = std::tan(shot.fov * D / 2); const Vec3 way = unit(f + r * ((x / W * 2 - 1) * k * W / H) + u * ((1 - y / H * 2) * k)), a = applyInverse(head.f, shot.p - head.o) - kMaskAt, b = applyInverse(head.f, way);
  const Vec3 R = kMaskR * 1.05, O{ a.x / R.x, a.y / R.y, a.z / R.z }, q{ b.x / R.x, b.y / R.y, b.z / R.z }; const double A = dot(q, q), B = dot(O, q), Q = B * B - A * (dot(O, O) - 1); if (Q < 0) return std::nullopt; const double s = (-B - std::sqrt(Q)) / A; if (s < 0) return std::nullopt; return O + q * s;
}
int Studio::inside(const Layer& l, const Vec3& p) { // the same sum as the paint shop's
  const bool text = l.kind == Layer::Text, number = text && !l.what.empty() && l.what.find_first_not_of("0123456789") == std::string::npos; const double hx = l.size * D * (text ? 1.35 : 1) * l.wide, hy = l.size * D * (text ? 1.35 : 1) / 2 * (text ? 0.8 : 2); const Vec3 n = kMaskR * (1 / .142); const auto egg = [&n](const Vec3& v) { return len({ v.x * n.x, v.y * n.y, v.z * n.z }); };
  for (const int s : { 1, -1 }) {
    if (s < 0 && !(l.both && std::fabs(l.a) > 4 && std::fabs(l.a) < 176)) break; const double a = l.a * D * s, e = l.e * D; const Vec3 c{ std::sin(a) * std::cos(e), std::sin(e), std::cos(a) * std::cos(e) }, r{ std::cos(a), 0, -std::sin(a) }, u{ -std::sin(a) * std::sin(e), std::cos(e), -std::cos(a) * std::sin(e) };
    double x = dot(p, r), y = dot(p, u); const double q = std::hypot(x, y), f = q > 1e-5 ? std::acos(clampd(dot(p, c), -1, 1)) / q : 1; x *= f * egg(r); y *= f * egg(u); const double t = l.turn * D * s, X = std::cos(t) * x + std::sin(t) * y, Y = -std::sin(t) * x + std::cos(t) * y; if (std::fabs(X) < hx * (number ? 0.5 : 0.95) && std::fabs(Y) < hy) return s;
  }
  return 0;
}
void Studio::turnOrMove(Ui& ui, double edge) {
  const Ui::Pointer& q = ui.pointer; if (q.x < edge && q.x >= 0 && ui.pointer.wheel != 0) { zoom0 = clampd(zoom0 * std::exp(ui.pointer.wheel * 0.11), 0.55, 2.2); ui.pointer.wheel = 0; } if (!q.down) { grip.reset(); return; }
  if (q.hit && q.x < edge && !ui.holdingAny()) {
    Grip g; g.x = q.x; g.y = q.y; g.yaw = yaw0; g.pitch = pitch0; focus.clear();
    if (tab != "club" && tab != "gear") if (const auto p = touchAt(q.x, q.y, wide, high)) for (int i = static_cast<int>(mask.layers.size()) - 1; i >= 0; i--) { const Layer& l = mask.layers[static_cast<size_t>(i)]; const int s = l.hidden ? 0 : inside(l, *p); if (!s) continue; remember("drag" + std::to_string(undo.size())); g.layer = sel = i; g.half = s; g.a = l.a; g.e = l.e; g.a0 = std::atan2(p->x, p->z) / D; g.e0 = std::asin(clampd(p->y, -1, 1)) / D; tab = "layers"; break; }
    grip = g; return;
  }
  if (!grip) return; const Grip& g = *grip;
  if (g.layer >= 0 && g.layer < static_cast<int>(mask.layers.size())) { const auto p = touchAt(q.x, q.y, wide, high); if (!p) return; Layer& l = mask.layers[static_cast<size_t>(g.layer)]; double a = wrap((g.a + wrap((std::atan2(p->x, p->z) / D - g.a0) * D) / D * g.half) * D) / D; if (std::fabs(a) < 3) a = 0; a = std::round(a * 10) / 10; const double e = std::round(clampd(g.e + std::asin(clampd(p->y, -1, 1)) / D - g.e0, -85, 88) * 10) / 10; if (a != l.a || e != l.e) { l.a = a; l.e = e; touch(); } }
  else { yaw0 = g.yaw + (q.x - g.x) * 0.0085 * 1080 / high; pitch0 = clampd(g.pitch + (q.y - g.y) * 0.005 * 1080 / high, -0.5, 1.35); }
}
void Studio::step(double dt) {
  const double k = 1 - std::exp(-dt * 9); yaw += (yaw0 - yaw) * k; pitch += (pitch0 - pitch) * k; zoom += (zoom0 - zoom) * k; saidT = maxd(0, saidT - dt); if (recastIn > 0 && (recastIn -= dt) <= 0) cast(); if (saveIn > 0 && (saveIn -= dt) <= 0) flush();
  if (thumbIn > 0 && (thumbIn -= dt) <= 0) { thumbMask = mask; thumbs++; }
}
void Studio::draw(Picture& out, double dt, double aspect) {
  Fitting& f = show.fitting; // while things change the mask is painted small and quick; then once more, fine, a band a frame
  if (dirty) { dirty = false; wardrobe.setMask(club, goalie, mask); job = maskJob(mask, club); Image a(1024, 512); parallelRows(a.h, [&](int from, int to) { maskRows(a, job, from, to, true); }); f.art = std::move(a); f.paint++; fineRow = -1; fineIn = 0.35; }
  else if (fineIn > 0 && (fineIn -= dt) <= 0) { fine = Image(2048, 1024); fineRow = 0; }
  if (fineRow >= 0) { parallelRows(32, [&](int from, int to) { maskRows(fine, job, fineRow + from, fineRow + to); }); fineRow += 32; if (fineRow >= fine.h) { f.art = std::move(fine); f.paint++; fineRow = -1; } }

  Match& W = *show.match(); const bool all = tab == "club", pads = tab == "gear"; const double blink = std::fmod(t, 4.1) < 0.13 ? 1 : 0, eyes = clampd(-yaw, -0.45, 0.45);
  Figure q = goalieIn(*W.goalies[side], all ? -0.95 : 0, all ? -0.7 : 0, yaw, pads ? Move::Stance : Move::Portrait, { pads || all ? clampd(-yaw * 0.25, -0.25, 0.25) : 0, 0.02, 0 }); q.eyeYaw = eyes; q.eyePitch = 0; q.face = { blink, blink, 0.03, 0, 0, 0.15, 0 }; head = { q.bones.o[kHead], q.bones.f[kHead] }; out.men.push_back(q);
  if (all) { StandIn a; a.eyeYaw = eyes; a.face = { blink, blink, 0.05, 0.3, 0, 0.1, 0.2 }; out.men.push_back(standIn(C().F[0][1], side, 0.15, 0.35, yaw + 0.1, a)); out.men.push_back(standIn(C().D[0][0], side, 1.25, -0.45, yaw + kPi * 0.93)); }
  const Vec3 c = pads ? Vec3{ 0, 0.80, 0.1 } : all ? Vec3{ 0.2, 1.02, 0 } : head.o + apply(head.f, kMaskAt); const double free = 1 - room, fov = pads || all ? 30 : 22, half = pads ? 1.10 : all ? 1.22 : 0.27, tall = maxd(half, half * (all ? 1.5 : pads ? 1.05 : 0.95) / (aspect * free)) * zoom, k = std::tan(fov * D / 2), dist = tall / k, aside = room * k * aspect * dist;
  shot.fov = fov; shot.p = { c.x + aside, maxd(0.12, c.y + std::sin(pitch) * dist), c.z + std::cos(pitch) * dist }; shot.at = { c.x + aside, c.y, c.z }; shot.up = { 0, 1, 0 }; shot.zNear = 0.05; out.cam = shot; out.focus = dist; out.blur = pads || all ? 1.4 : 5; out.dim = 0.84;
}

} // namespace fsh
