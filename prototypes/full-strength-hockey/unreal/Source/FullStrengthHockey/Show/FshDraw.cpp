// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#include "FshDraw.h"
#include <algorithm>

namespace fsh {

// ---- the picture of letters ---------------------------------------------------------------------------------
void Atlas::clear() {
  std::fill(image.px.begin(), image.px.end(), static_cast<uint8_t>(0)); for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) std::fill_n(image.at(x, y), 4, static_cast<uint8_t>(255)); // plain boxes use this corner
  shelfX = 8; shelfY = 0; shelfH = 8; sprites.clear(); glyphs.clear(); full = false; dirty[0] = dirty[1] = 0; dirty[2] = dirty[3] = kSize;
}
bool Atlas::place(int w, int h, Spot& s) {
  if (w + 2 > kSize) { full = true; return false; } if (shelfX + w + 2 > kSize) { shelfY += shelfH; shelfX = 0; shelfH = 0; } if (shelfY + h + 2 > kSize) { full = true; return false; }
  s.x = shelfX + 1; s.y = shelfY + 1; s.w = w; s.h = h; shelfX += w + 2; shelfH = std::max(shelfH, h + 2); return true;
}
void Atlas::touch(const Spot& s) { dirty[0] = std::min(dirty[0], s.x - 1); dirty[1] = std::min(dirty[1], s.y - 1); dirty[2] = std::max(dirty[2], s.x + s.w + 1); dirty[3] = std::max(dirty[3], s.y + s.h + 1); }
const Atlas::Spot& Atlas::glyph(const std::string& font, uint32_t code, int size10) {
  const uint64_t key = (std::hash<std::string>()(font) & 0xffffff) << 40 ^ static_cast<uint64_t>(size10) << 21 ^ code; const auto f = glyphs.find(key); if (f != glyphs.end()) return f->second;
  Spot s; const Font& F = fonts.get(font); const Font::Glyph& g = F.glyph(code); const double k = size10 / 10000.0; double x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  Path p = g.path; for (Path::Run& r : p.runs) for (P2& q : r.p) { q.x *= k; q.y *= k; x0 = mind(x0, q.x); y0 = mind(y0, q.y); x1 = maxd(x1, q.x); y1 = maxd(y1, q.y); }
  if (x1 > x0) {
    const int left = static_cast<int>(std::floor(x0)) - 1, top = static_cast<int>(std::floor(y0)) - 1, w = static_cast<int>(std::ceil(x1)) + 1 - left, h = static_cast<int>(std::ceil(y1)) + 1 - top;
    for (Path::Run& r : p.runs) for (P2& q : r.p) { q.x -= left; q.y -= top; }
    if (place(w, h, s)) { s.left = left; s.top = top; const std::vector<uint8_t> c = coverage(p, w, h); for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { uint8_t* q = image.at(s.x + x, s.y + y); q[0] = q[1] = q[2] = 255; q[3] = c[static_cast<size_t>(y * w + x)]; } touch(s); }
  }
  return glyphs.emplace(key, s).first->second;
}
const Atlas::Spot& Atlas::sprite(const std::string& name, int w, int h, uint64_t version, const std::function<void(Painter&)>& paint) {
  const std::string key = name + '#' + std::to_string(w) + 'x' + std::to_string(h); auto f = sprites.find(key); if (f != sprites.end() && f->second.made == version) return f->second;
  Spot s; if (f != sprites.end()) s = f->second; else place(w, h, s); s.made = version;
  if (s.w) { Image m(w, h); Painter p(m); paint(p); for (int y = 0; y < h; y++) std::copy_n(m.at(0, y), static_cast<size_t>(w) * 4, image.at(s.x, s.y + y)); touch(s); }
  return sprites[key] = s;
}

// ---- the list ------------------------------------------------------------------------------------------------
void Draw::begin(double width, double height) { W = width; H = height; rem = clampd(mind(W * 0.0105, H * 0.019), 14, 44); if (atlas.full) atlas.clear(); list.clear(); alpha = 1; dx = dy = 0; clipOff(); }
void Draw::put(double x0, double y0, double x1, double y1, double u0, double v0, double u1, double v1, const Colour* c) {
  x0 += dx; x1 += dx; y0 += dy; y1 += dy; if (x1 <= x0 || y1 <= y0) return; const double cx0 = maxd(x0, clip[0]), cy0 = maxd(y0, clip[1]), cx1 = mind(x1, clip[2]), cy1 = mind(y1, clip[3]); if (cx1 <= cx0 || cy1 <= cy0) return;
  const double du = (u1 - u0) / (x1 - x0), dv = (v1 - v0) / (y1 - y0); const auto at = [&](double x, double y) {
    const auto fx = static_cast<float>((x - x0) / (x1 - x0)), fy = static_cast<float>((y - y0) / (y1 - y0)); Colour q; const auto k = [&](float Colour::*m) { return (c[0].*m * (1 - fx) + c[1].*m * fx) * (1 - fy) + (c[3].*m * (1 - fx) + c[2].*m * fx) * fy; }; q.r = k(&Colour::r); q.g = k(&Colour::g); q.b = k(&Colour::b); q.a = k(&Colour::a) * static_cast<float>(alpha);
    return Corner{ static_cast<float>(x), static_cast<float>(y), static_cast<float>((u0 + (x - x0) * du) / Atlas::kSize), static_cast<float>((v0 + (y - y0) * dv) / Atlas::kSize), q }; };
  const Corner a = at(cx0, cy0), b = at(cx1, cy0), d = at(cx1, cy1), e = at(cx0, cy1); for (const Corner& q : { a, b, d, a, d, e }) list.push_back(q);
}
void Draw::tri(P2 a, P2 b, P2 c, const Colour& ca, const Colour& cb, const Colour& cc) {
  const auto add = [&](P2 p, const Colour& q) { list.push_back({ static_cast<float>(p.x + dx), static_cast<float>(p.y + dy), 2.f / Atlas::kSize, 2.f / Atlas::kSize, q.fade(alpha) }); }; add(a, ca); add(b, cb); add(c, cc);
}
void Draw::shade(double x, double y, double w, double h, const Colour& ul, const Colour& ur, const Colour& lr, const Colour& ll) { const Colour c[4] = { ul, ur, lr, ll }; put(x, y, x + w, y + h, 2, 2, 2, 2, c); }
void Draw::frame(double x, double y, double w, double h, double t, const Colour& c) { rect(x - t, y - t, w + 2 * t, t, c); rect(x - t, y + h, w + 2 * t, t, c); rect(x - t, y, t, h, c); rect(x + w, y, t, h, c); }
void Draw::shadow(double x, double y, double w, double h, double b, double k) {
  const Colour in(0, 0, 0, static_cast<float>(k)), out(0, 0, 0, 0), half(0, 0, 0, static_cast<float>(k * 0.4)); (void)half;
  shade(x, y - b, w, b, out, out, in, in); shade(x, y + h, w, b, in, in, out, out); shade(x - b, y, b, h, out, in, in, out); shade(x + w, y, b, h, in, out, out, in);
  shade(x - b, y - b, b, b, out, out, in, out); shade(x + w, y - b, b, b, out, out, out, in); shade(x + w, y + h, b, b, in, out, out, out); shade(x - b, y + h, b, b, out, in, out, out);
}
void Draw::round(double x, double y, double w, double h, double r, const Colour& c) {
  r = mind(r, mind(w, h) / 2); const int n = std::clamp(static_cast<int>(r * 0.7) + 3, 4, 20); std::vector<P2> in, out; const P2 m{ x + w / 2, y + h / 2 }; const double f = 0.75;
  const P2 k[4] = { { x + w - r, y + r }, { x + w - r, y + h - r }, { x + r, y + h - r }, { x + r, y + r } }; for (int q = 0; q < 4; q++) for (int i = 0; i <= n; i++) { const double a = (q - 1 + static_cast<double>(i) / n) * kPi / 2, s = std::sin(a), t = std::cos(a); in.push_back({ k[q].x + t * (r - f), k[q].y + s * (r - f) }); out.push_back({ k[q].x + t * (r + f), k[q].y + s * (r + f) }); }
  const Colour none = c.fade(0); for (size_t i = 0; i < in.size(); i++) { const size_t j = (i + 1) % in.size(); tri(m, in[i], in[j], c, c, c); tri(in[i], out[i], out[j], c, none, none); tri(in[i], out[j], in[j], c, none, c); }
}
void Draw::ring(double x, double y, double r, double wide, const Colour& c, double from, double part) {
  const int n = std::max(3, static_cast<int>(48 * part)); const Colour none = c.fade(0); const double e[4] = { r - wide / 2 - .75, r - wide / 2 + .25, r + wide / 2 - .25, r + wide / 2 + .75 }; const Colour q[4] = { none, c, c, none };
  for (int i = 0; i < n; i++) { const double a = from + kTau * part * i / n, b = from + kTau * part * (i + 1) / n; const auto at = [&](double t, double l) { return P2{ x + std::sin(t) * l, y - std::cos(t) * l }; }; for (int k = 0; k < 3; k++) { tri(at(a, e[k]), at(a, e[k + 1]), at(b, e[k + 1]), q[k], q[k + 1], q[k + 1]); tri(at(a, e[k]), at(b, e[k + 1]), at(b, e[k]), q[k], q[k + 1], q[k]); } }
}
void Draw::lean(double x, double y, double w, double h, double s, const Colour& c) { const P2 a{ x + s, y }, b{ x + w + s, y }, d{ x + w, y + h }, e{ x, y + h }; tri(a, b, d, c, c, c); tri(a, d, e, c, c, c); }
double Draw::text(const std::string& font, const std::string& s, double x, double y, double size, const Colour& c, Align align, double spacing) {
  const int s10 = std::max(40, static_cast<int>(std::lround(size * 2)) * 5); const Font& F = fonts.get(font); const double k = s10 / 10000.0, w = fonts.width(font, s, s10 / 10.0, spacing); if (align != Align::Left) x -= align == Align::Centre ? w / 2 : w;
  const double base = std::round(y + F.capital * k / 2); size_t i = 0; const Colour q[4] = { c, c, c, c };
  while (i < s.size()) { const uint32_t code = nextCode(s, i); const Atlas::Spot& g = atlas.glyph(font, code, s10); if (g.w) { const double gx = std::round(x) + g.left, gy = base + g.top; put(gx, gy, gx + g.w, gy + g.h, g.x, g.y, g.x + g.w, g.y + g.h, q); } x += F.glyph(code).width * k + spacing; }
  return w;
}
double Draw::key(const std::string& s, double x, double y, double size) {
  const double t = size * 0.95, w = maxd(t * 1.6, fonts.width("bold", s, t) + t * 0.9), h = t * 1.46; round(std::round(x), std::round(y - h / 2), std::round(w), std::round(h), t * 0.18, Colour::hex(0xeef4f7)); text("bold", s, x + w / 2, y, t, Colour::hex(0x0a1119), Align::Centre); return w;
}
double Draw::words(const std::string& s, double x, double y, double wide, double size, const Colour& c, double line, bool paint) {
  struct Bit { std::string t; bool bold, key, space; }; std::vector<Bit> bits; bool bold = false; std::string t; const auto flush = [&](bool space) { if (!t.empty()) bits.push_back({ t, bold, false, space }); else if (space && !bits.empty()) bits.back().space = true; t.clear(); };
  for (size_t i = 0; i < s.size(); i++) { const char q = s[i]; if (q == '*') { flush(false); bold = !bold; } else if (q == '[') { flush(false); const size_t e = s.find(']', i); bits.push_back({ s.substr(i + 1, e - i - 1), false, true, false }); i = e; } else if (q == ' ') flush(true); else t += q; } flush(false);
  widest = 0; double cx = x, cy = y + size * line / 2; const double gap = fonts.width("text", " ", size); const auto width = [&](const Bit& b) { return b.key ? maxd(size * 1.52, fonts.width("bold", b.t, size * .95) + size * .855) + size * .1 : fonts.width(b.bold ? "bold" : "text", b.t, size); };
  for (size_t i = 0; i < bits.size();) { size_t e = i; double w = 0; do w += width(bits[e]); while (!bits[e++].space && e < bits.size()); if (cx > x && cx + w > x + wide) { cx = x; cy += size * line; } for (; i < e; i++) { const Bit& b = bits[i]; if (paint) { if (b.key) key(b.t, cx, cy, size); else text(b.bold ? "bold" : "text", b.t, cx, cy, size, c); } cx += width(b); } widest = maxd(widest, cx - x); cx += gap; }
  return cy + size * line / 2 - y;
}
void Draw::sprite(const std::string& name, uint64_t version, double x, double y, double w, double h, const std::function<void(Painter&)>& paint, const Colour& tint, double detail) {
  const int pw = std::clamp(static_cast<int>(std::lround(w * detail)), 1, 1000), ph = std::clamp(static_cast<int>(std::lround(h * detail)), 1, 1000); const Atlas::Spot& s = atlas.sprite(name, pw, ph, version, paint); if (!s.w) return; const Colour q[4] = { tint, tint, tint, tint }; if (detail == 1) { x = std::round(x); y = std::round(y); w = pw; h = ph; } put(x, y, x + w, y + h, s.x, s.y, s.x + s.w, s.y + s.h, q);
}

} // namespace fsh
