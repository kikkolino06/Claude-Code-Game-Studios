// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#include "FshPaint.h"
#include <algorithm>
#include <cstdlib>
#include <cstring>

namespace fsh {

namespace {
uint8_t byteOf(double v) { return static_cast<uint8_t>(clampd(v, 0, 1) * 255 + 0.5); }
constexpr int kRows = 8;                // sub-rows a pixel is cut into

/** Fill weights row by row: call(y, x0, x1, weights) for every row the shape touches. */
template <class Call> void sweep(const std::vector<Path::Run>& shape, bool evenOdd, int x0, int y0, int x1, int y1, Call call) {
  struct Edge { double x, slope; int from, to, way; }; // in sub-rows
  std::vector<Edge> edges; int top = y1 * kRows, low = y0 * kRows;
  for (const Path::Run& run : shape) {
    const size_t n = run.p.size(); if (n < 2) continue;
    for (size_t i = 0; i < n; i++) {
      P2 a = run.p[i], b = run.p[(i + 1) % n]; int way = 1; if (a.y > b.y) { std::swap(a, b); way = -1; }
      const int from = std::max(y0 * kRows, static_cast<int>(std::ceil(a.y * kRows - 0.5))), to = std::min(y1 * kRows, static_cast<int>(std::ceil(b.y * kRows - 0.5)));
      if (from >= to) continue;
      const double slope = (b.x - a.x) / (b.y - a.y); edges.push_back({ a.x + ((from + 0.5) / kRows - a.y) * slope, slope / kRows, from, to, way }); top = std::min(top, from); low = std::max(low, to);
    }
  }
  if (edges.empty()) return;
  std::sort(edges.begin(), edges.end(), [](const Edge& a, const Edge& b) { return a.from < b.from; });
  std::vector<float> row(static_cast<size_t>(x1 - x0) + 2); struct Cross { double x; int way; }; std::vector<Cross> cross; std::vector<Edge> live; size_t next = 0;
  for (int y = top / kRows; y * kRows < low; y++) {
    std::fill(row.begin(), row.end(), 0.0f); double least = x1, most = x0;
    for (int s = y * kRows; s < (y + 1) * kRows; s++) {
      while (next < edges.size() && edges[next].from <= s) live.push_back(edges[next++]);
      live.erase(std::remove_if(live.begin(), live.end(), [s](const Edge& e) { return e.to <= s; }), live.end());
      cross.clear(); for (Edge& e : live) { cross.push_back({ e.x, e.way }); e.x += e.slope; }
      std::sort(cross.begin(), cross.end(), [](const Cross& a, const Cross& b) { return a.x < b.x; });
      int wind = 0;
      for (size_t i = 0; i + 1 < cross.size(); i++) {
        wind += cross[i].way; if (evenOdd ? !((i + 1) & 1) : wind == 0) continue;
        const double a = clampd(cross[i].x, x0, x1), b = clampd(cross[i + 1].x, x0, x1); if (b <= a) continue;
        least = mind(least, a); most = maxd(most, b); const int ia = static_cast<int>(a) - x0, ib = static_cast<int>(b) - x0; const float w = 1.0f / kRows;
        if (ia == ib) row[static_cast<size_t>(ia)] += static_cast<float>(b - a) * w;
        else { row[static_cast<size_t>(ia)] += static_cast<float>(ia + x0 + 1 - a) * w; for (int k = ia + 1; k < ib; k++) row[static_cast<size_t>(k)] += w; row[static_cast<size_t>(ib)] += static_cast<float>(b - ib - x0) * w; }
      }
    }
    if (most > least) call(y, static_cast<int>(least), std::min(x1, static_cast<int>(most) + 1), row.data());
  }
}
void curve(std::vector<P2>& out, P2 a, P2 b, P2 c, P2 d, double detail) {
  const double l = std::hypot(b.x - a.x, b.y - a.y) + std::hypot(c.x - b.x, c.y - b.y) + std::hypot(d.x - c.x, d.y - c.y); const int n = static_cast<int>(clampd(std::sqrt(l) * detail, 3, 48));
  for (int i = 1; i <= n; i++) { const double t = static_cast<double>(i) / n, u = 1 - t, k0 = u * u * u, k1 = 3 * u * u * t, k2 = 3 * u * t * t, k3 = t * t * t; out.push_back({ k0 * a.x + k1 * b.x + k2 * c.x + k3 * d.x, k0 * a.y + k1 * b.y + k2 * c.y + k3 * d.y }); }
}
/** The arc of an ellipse, the way drawing programs describe it. */
void arc(std::vector<P2>& out, P2 a, double rx, double ry, double turnBy, bool big, bool clockwise, P2 b) {
  const double c = std::cos(turnBy * kDeg), s = std::sin(turnBy * kDeg), dx = (a.x - b.x) / 2, dy = (a.y - b.y) / 2, x = c * dx + s * dy, y = -s * dx + c * dy; rx = std::fabs(rx); ry = std::fabs(ry); if (rx < 1e-9 || ry < 1e-9) { out.push_back(b); return; }
  const double grow = x * x / (rx * rx) + y * y / (ry * ry); if (grow > 1) { rx *= std::sqrt(grow); ry *= std::sqrt(grow); }
  double k = maxd(0, (rx * rx * ry * ry - rx * rx * y * y - ry * ry * x * x) / (rx * rx * y * y + ry * ry * x * x)); k = std::sqrt(k) * (big == clockwise ? -1 : 1);
  const double cx1 = k * rx * y / ry, cy1 = -k * ry * x / rx, cx = c * cx1 - s * cy1 + (a.x + b.x) / 2, cy = s * cx1 + c * cy1 + (a.y + b.y) / 2, t0 = std::atan2((y - cy1) / ry, (x - cx1) / rx); double sweepBy = std::atan2((-y - cy1) / ry, (-x - cx1) / rx) - t0;
  if (clockwise && sweepBy < 0) sweepBy += kTau; if (!clockwise && sweepBy > 0) sweepBy -= kTau;
  const int n = std::max(4, static_cast<int>(std::fabs(sweepBy) * 14)); for (int i = 1; i <= n; i++) { const double t = t0 + sweepBy * i / n, px = rx * std::cos(t), py = ry * std::sin(t); out.push_back({ cx + c * px - s * py, cy + s * px + c * py }); }
}
} // namespace

uint32_t Colour::rgb() const { return static_cast<uint32_t>(byteOf(r)) << 16 | static_cast<uint32_t>(byteOf(g)) << 8 | byteOf(b); }
double lum(uint32_t c) { return ((c >> 16 & 255) * 0.299 + (c >> 8 & 255) * 0.587 + (c & 255) * 0.114) / 255; }
uint32_t mixRgb(uint32_t a, uint32_t b, double t) {
  uint32_t o = 0; for (int s = 0; s < 24; s += 8) { const double x = a >> s & 255, y = b >> s & 255; o |= static_cast<uint32_t>(std::lround(x + (y - x) * t)) << s; } return o;
}

void Image::fill(const Colour& c) { const uint8_t q[4] = { byteOf(c.r), byteOf(c.g), byteOf(c.b), byteOf(c.a) }; for (size_t i = 0; i < px.size(); i += 4) std::memcpy(&px[i], q, 4); }
Colour Image::sample(double u, double v, bool aroundX) const {
  const double x = u * w - 0.5, y = v * h - 0.5; const int ix = static_cast<int>(std::floor(x)), iy = static_cast<int>(std::floor(y)); const double fx = x - ix, fy = y - iy; double o[4] = { 0, 0, 0, 0 };
  for (int k = 0; k < 4; k++) {
    int qx = ix + (k & 1); const int qy = std::clamp(iy + (k >> 1), 0, h - 1); qx = aroundX ? (qx % w + w) % w : std::clamp(qx, 0, w - 1);
    const uint8_t* p = at(qx, qy); const double k0 = (k & 1 ? fx : 1 - fx) * (k >> 1 ? fy : 1 - fy) * p[3]; o[0] += k0 * p[0]; o[1] += k0 * p[1]; o[2] += k0 * p[2]; o[3] += k0;
  }
  if (o[3] < 1e-6) return { 0, 0, 0, 0 };
  return { static_cast<float>(o[0] / o[3] / 255), static_cast<float>(o[1] / o[3] / 255), static_cast<float>(o[2] / o[3] / 255), static_cast<float>(o[3] / 255) };
}
Image halved(const Image& s) {
  Image o(std::max(1, s.w / 2), std::max(1, s.h / 2));
  for (int y = 0; y < o.h; y++) for (int x = 0; x < o.w; x++) {
    int c[3] = { 0, 0, 0 }, a = 0, plain[3] = { 0, 0, 0 };
    for (int k = 0; k < 4; k++) { const uint8_t* p = s.at(std::min(s.w - 1, x * 2 + (k & 1)), std::min(s.h - 1, y * 2 + (k >> 1))); a += p[3]; for (int q = 0; q < 3; q++) { c[q] += p[q] * p[3]; plain[q] += p[q]; } }
    uint8_t* d = o.at(x, y); for (int q = 0; q < 3; q++) d[q] = static_cast<uint8_t>(a ? c[q] / a : plain[q] / 4); d[3] = static_cast<uint8_t>((a + 2) / 4);
  }
  return o;
}

Path Path::parse(const std::string& s, double detail) {
  Path out; const char* p = s.c_str(); char cmd = 0; P2 at, start, ctrl; bool curved = false; std::vector<P2>* run = nullptr;
  auto num = [&p]() { while (*p == ' ' || *p == ',') p++; char* end = nullptr; const double v = std::strtod(p, &end); p = end == p ? p + 1 : end; return v; };
  auto begin = [&]() { if (!run) { out.runs.push_back({ { at }, false }); run = &out.runs.back().p; start = at; } };
  while (true) {
    while (*p == ' ' || *p == ',') p++;
    if (!*p) break;
    if (std::isalpha(static_cast<unsigned char>(*p))) cmd = *p++;
    const char c = static_cast<char>(std::toupper(cmd)); const bool rel = cmd >= 'a'; const P2 o = rel ? at : P2{ 0, 0 };
    if (c == 'Z') { if (run) { out.runs.back().closed = true; at = start; run = nullptr; } curved = false; continue; }
    if (c == 'M') { const double x = num() + o.x, y = num() + o.y; at = start = { x, y }; run = nullptr; begin(); cmd = rel ? 'l' : 'L'; curved = false; continue; }
    begin();
    if (c == 'L') { const double x = num() + o.x, y = num() + o.y; at = { x, y }; run->push_back(at); curved = false; }
    else if (c == 'H') { at.x = num() + o.x; run->push_back(at); curved = false; }
    else if (c == 'V') { at.y = num() + o.y; run->push_back(at); curved = false; }
    else if (c == 'C') { P2 q[3]; for (P2& v : q) { v.x = num() + o.x; v.y = num() + o.y; } curve(*run, at, q[0], q[1], q[2], detail); ctrl = q[1]; at = q[2]; curved = true; }
    else if (c == 'S') { P2 q[2]; for (P2& v : q) { v.x = num() + o.x; v.y = num() + o.y; } const P2 f = curved ? P2{ 2 * at.x - ctrl.x, 2 * at.y - ctrl.y } : at; curve(*run, at, f, q[0], q[1], detail); ctrl = q[0]; at = q[1]; curved = true; }
    else if (c == 'Q') { P2 q[2]; for (P2& v : q) { v.x = num() + o.x; v.y = num() + o.y; } curve(*run, at, { at.x + (q[0].x - at.x) * 2 / 3, at.y + (q[0].y - at.y) * 2 / 3 }, { q[1].x + (q[0].x - q[1].x) * 2 / 3, q[1].y + (q[0].y - q[1].y) * 2 / 3 }, q[1], detail); at = q[1]; curved = false; }
    else if (c == 'A') { const double rx = num(), ry = num(), r = num(); const bool big = num() != 0, cw = num() != 0; const double x = num() + o.x, y = num() + o.y; arc(*run, at, rx, ry, r, big, cw, { x, y }); at = { x, y }; curved = false; }
    else num(); // an unknown command: skip its numbers
  }
  return out;
}

// ---- letters --------------------------------------------------------------------------------------------------
Fonts fonts;
uint32_t nextCode(const std::string& t, size_t& i) {
  const auto c = static_cast<unsigned char>(t[i++]); if (c < 0x80) return c;
  const int more = c >= 0xF0 ? 3 : c >= 0xE0 ? 2 : 1; uint32_t v = c & (0x3Fu >> more); for (int k = 0; k < more && i < t.size(); k++) v = v << 6 | (static_cast<unsigned char>(t[i++]) & 63u); return v;
}
const Font::Glyph& Font::glyph(uint32_t code) const { static const Glyph none; auto f = glyphs.find(code); if (f == glyphs.end()) f = glyphs.find('?'); return f == glyphs.end() ? none : f->second; }
bool Fonts::load(const std::string& s) {
  Font* f = nullptr; size_t i = 0;
  while (i < s.size()) {
    size_t e = s.find('\n', i); if (e == std::string::npos) e = s.size(); const std::string l = s.substr(i, e - i); i = e + 1;
    if (l.size() < 3) continue;
    if (l[0] == 'F') { const size_t a = l.find(' ', 2); f = &fonts[l.substr(2, a - 2)]; char* p = nullptr; f->ascent = std::strtod(l.c_str() + a, &p); f->descent = std::strtod(p, &p); f->capital = std::strtod(p, &p); }
    else if (l[0] == 'G' && f) { char* p = nullptr; const auto code = static_cast<uint32_t>(std::strtol(l.c_str() + 2, &p, 10)); Font::Glyph& g = f->glyphs[code]; g.width = std::strtod(p, &p); while (*p == ' ') p++; g.path = Path::parse(p, 0.45); g.drawn = !g.path.runs.empty(); }
  }
  return !fonts.empty();
}
const Font& Fonts::get(const std::string& name) const { auto f = fonts.find(name); if (f == fonts.end()) f = fonts.find("text"); return f == fonts.end() ? none : f->second; }
double Fonts::width(const std::string& font, const std::string& t, double size, double spacing) const { const Font& f = get(font); double w = 0; for (size_t i = 0; i < t.size();) w += f.glyph(nextCode(t, i)).width / 1000 * size + spacing; return t.empty() ? 0 : w - spacing; }

// ---- painting ----------------------------------------------------------------------------------------------------
void Painter::clipTo(double x, double y, double w, double h) { clip[0] = maxd(0, x); clip[1] = maxd(0, y); clip[2] = mind(im.w, x + w); clip[3] = mind(im.h, y + h); }
void Painter::cover(const std::vector<Path::Run>& shape, const Colour& c, bool evenOdd) {
  const int x0 = static_cast<int>(clip[0]), y0 = static_cast<int>(clip[1]), x1 = static_cast<int>(clip[2]), y1 = static_cast<int>(clip[3]); if (x1 <= x0 || y1 <= y0) return;
  const double strength = clampd(c.a * alpha, 0, 1); const double col[3] = { c.r * 255, c.g * 255, c.b * 255 };
  sweep(shape, evenOdd, x0, y0, x1, y1, [&](int y, int from, int to, const float* w) {
    for (int x = from; x < to; x++) {
      const double k = mind(1, static_cast<double>(w[x - x0])) * strength; if (k <= 0.001) continue;
      uint8_t* d = im.at(x, y); const double was = d[3] / 255.0;
      if (erase) { d[3] = static_cast<uint8_t>(was * (1 - k) * 255 + 0.5); continue; }
      const double a = k + was * (1 - k); for (int q = 0; q < 3; q++) d[q] = static_cast<uint8_t>((col[q] * k + d[q] * was * (1 - k)) / a + 0.5); d[3] = static_cast<uint8_t>(a * 255 + 0.5);
    }
  });
}
void Painter::fill(const Path& path, const Colour& c, bool evenOdd) { std::vector<Path::Run> r = path.runs; for (auto& q : r) for (P2& p : q.p) p = now(p); cover(r, c, evenOdd); }
void Painter::stroke(const Path& path, double width, const Colour& c, bool sharp) {
  std::vector<Path::Run> out; const double h = width / 2;
  auto put = [&](std::vector<P2> p) { for (P2& q : p) q = now(q); double a = 0; for (size_t i = 0; i < p.size(); i++) { const P2 u = p[i], v = p[(i + 1) % p.size()]; a += u.x * v.y - v.x * u.y; } if (a < 0) std::reverse(p.begin(), p.end()); out.push_back({ std::move(p), true }); };
  for (const Path::Run& run : path.runs) {
    std::vector<P2> p; for (const P2& q : run.p) if (p.empty() || std::hypot(q.x - p.back().x, q.y - p.back().y) > 1e-6) p.push_back(q);
    if (run.closed && p.size() > 1 && std::hypot(p.front().x - p.back().x, p.front().y - p.back().y) < 1e-6) p.pop_back();
    const size_t n = p.size(); if (!n) continue;
    const size_t parts = run.closed && n > 2 ? n : n - 1; auto side = [&](size_t i) { const P2 a = p[i % n], b = p[(i + 1) % n]; const double l = orOne(std::hypot(b.x - a.x, b.y - a.y)); return P2{ -(b.y - a.y) / l * h, (b.x - a.x) / l * h }; };
    auto round = [&](P2 q) { std::vector<P2> o; const int m = std::max(8, static_cast<int>(std::sqrt(h * std::sqrt(std::fabs(now.a * now.d - now.b * now.c))) * 7)); for (int k = 0; k < m; k++) o.push_back({ q.x + std::cos(kTau * k / m) * h, q.y + std::sin(kTau * k / m) * h }); put(std::move(o)); };
    if (n == 1) { round(p[0]); continue; }
    for (size_t i = 0; i < parts; i++) { const P2 a = p[i], b = p[(i + 1) % n], s = side(i); put({ { a.x + s.x, a.y + s.y }, { b.x + s.x, b.y + s.y }, { b.x - s.x, b.y - s.y }, { a.x - s.x, a.y - s.y } }); }
    for (size_t i = 0; i < n; i++) {
      const bool end = !(run.closed && n > 2) && (i == 0 || i == n - 1); if (!sharp || end) { round(p[i]); continue; }
      P2 u = side((i + n - 1) % n), v = side(i); const double cr = u.x * v.y - u.y * v.x; if (std::fabs(cr) < 1e-9) continue; if (cr > 0) { u = { -u.x, -u.y }; v = { -v.x, -v.y }; } // the outer side of the corner
      const P2 m{ u.x + v.x, u.y + v.y }; const double mm = m.x * m.x + m.y * m.y, k = 2 * h * h / orOne(mm); const P2 q = p[i];
      if (k * std::sqrt(mm) < 3 * h) put({ q, { q.x + u.x, q.y + u.y }, { q.x + m.x * k, q.y + m.y * k }, { q.x + v.x, q.y + v.y } }); else put({ q, { q.x + u.x, q.y + u.y }, { q.x + v.x, q.y + v.y } });
    }
  }
  cover(out, c, false);
}
void Painter::rect(double x, double y, double w, double h, const Colour& c) { Path p; p.add({ { x, y }, { x + w, y }, { x + w, y + h }, { x, y + h } }, true); fill(p, c); }
void Painter::line(P2 a, P2 b, double width, const Colour& c) { Path p; p.add({ a, b }, false); stroke(p, width, c); }
void Painter::disc(double x, double y, double r, const Colour& c) { Path p; std::vector<P2> o; for (int k = 0; k < 40; k++) o.push_back({ x + std::cos(kTau * k / 40) * r, y + std::sin(kTau * k / 40) * r }); p.add(std::move(o), true); fill(p, c); }
double Painter::text(const std::string& font, const std::string& s, double x, double y, double size, const Colour& c, Align align, double spacing, double outline, const Colour& edge) {
  const Font& f = fonts.get(font); const double w = fonts.width(font, s, size, spacing), k = size / 1000; double cx = align == Align::Centre ? x - w / 2 : align == Align::Right ? x - w : x; const Affine keep = now;
  for (int pass = outline > 0 ? 0 : 1; pass < 2; pass++) {
    double at = cx; for (size_t i = 0; i < s.size();) { const Font::Glyph& g = f.glyph(nextCode(s, i)); if (g.drawn) { now = keep * Affine::move(at, y + f.capital * k / 2) * Affine::scale(k, k); if (pass) fill(g.path, c); else stroke(g.path, outline / k, edge); } at += g.width * k + spacing; }
  }
  now = keep; return w;
}
void Painter::image(const Image& src, double x, double y, double w, double h) {
  if (src.empty()) return; const Image* s = &src; Image little; const double grow = std::sqrt(std::fabs(now.a * now.d - now.b * now.c)); while (s->w > w * grow * 2 && s->w > 1) { little = halved(*s); s = &little; }
  const double det = now.a * now.d - now.b * now.c; if (std::fabs(det) < 1e-12) return; const P2 c[4] = { now({ x, y }), now({ x + w, y }), now({ x + w, y + h }), now({ x, y + h }) }; double lo[2] = { 1e9, 1e9 }, hi[2] = { -1e9, -1e9 }; for (const P2& q : c) { lo[0] = mind(lo[0], q.x); lo[1] = mind(lo[1], q.y); hi[0] = maxd(hi[0], q.x); hi[1] = maxd(hi[1], q.y); }
  for (int py = static_cast<int>(maxd(clip[1], std::floor(lo[1]))); py < static_cast<int>(mind(clip[3], std::ceil(hi[1]))); py++) for (int px = static_cast<int>(maxd(clip[0], std::floor(lo[0]))); px < static_cast<int>(mind(clip[2], std::ceil(hi[0]))); px++) {
    const double qx = px + 0.5 - now.e, qy = py + 0.5 - now.f, u = ((now.d * qx - now.c * qy) / det - x) / w, v = ((now.a * qy - now.b * qx) / det - y) / h; if (u < 0 || v < 0 || u > 1 || v > 1) continue;
    const Colour s0 = s->sample(u, v); const double k = s0.a * alpha; if (k <= 0.001) continue; uint8_t* d = im.at(px, py); const double was = d[3] / 255.0, a = k + was * (1 - k); const double col[3] = { s0.r * 255, s0.g * 255, s0.b * 255 };
    for (int q = 0; q < 3; q++) d[q] = static_cast<uint8_t>((col[q] * k + d[q] * was * (1 - k)) / a + 0.5); d[3] = static_cast<uint8_t>(a * 255 + 0.5);
  }
}
std::vector<uint8_t> coverage(const Path& path, int w, int h, bool evenOdd) {
  std::vector<uint8_t> o(static_cast<size_t>(w) * static_cast<size_t>(h)); sweep(path.runs, evenOdd, 0, 0, w, h, [&](int y, int from, int to, const float* k) { for (int x = from; x < to; x++) o[static_cast<size_t>(y) * static_cast<size_t>(w) + static_cast<size_t>(x)] = byteOf(k[x]); }); return o;
}

} // namespace fsh
