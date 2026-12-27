// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// A small painter: shapes, lines and letters on a picture in memory. Crests, jerseys' names and numbers,
// masks, the ice, the scoreboard and every screen of the game are drawn with it, so none of that needs
// the engine and all of it can be looked at without one.
#include "../Core/FshMath.h"
#include <functional>
#include <map>
#include <memory>
#include <string>
#include <unordered_map>

namespace fsh {

/** A colour as people pick it (sRGB), 0..1, with how solid it is. */
struct Colour {
  float r = 0, g = 0, b = 0, a = 1;
  Colour() = default;
  constexpr Colour(float red, float green, float blue, float alpha = 1) : r(red), g(green), b(blue), a(alpha) {}
  /** From 0xRRGGBB. */
  static Colour hex(uint32_t rgb, double alpha = 1) { return { static_cast<float>(rgb >> 16 & 255) / 255, static_cast<float>(rgb >> 8 & 255) / 255, static_cast<float>(rgb & 255) / 255, static_cast<float>(alpha) }; }
  uint32_t rgb() const;
  Colour fade(double k) const { return { r, g, b, static_cast<float>(a * k) }; }
};
/** Brightness of 0xRRGGBB, 0..1. */
double lum(uint32_t rgb);
uint32_t mixRgb(uint32_t a, uint32_t b, double t);

/** A picture: 8 bits a channel, red first, not premultiplied. */
struct Image {
  int w = 0, h = 0;
  std::vector<uint8_t> px;
  Image() = default;
  Image(int width, int height) : w(width), h(height), px(static_cast<size_t>(width) * static_cast<size_t>(height) * 4) {}
  bool empty() const { return px.empty(); }
  uint8_t* at(int x, int y) { return &px[(static_cast<size_t>(y) * static_cast<size_t>(w) + static_cast<size_t>(x)) * 4]; }
  const uint8_t* at(int x, int y) const { return &px[(static_cast<size_t>(y) * static_cast<size_t>(w) + static_cast<size_t>(x)) * 4]; }
  void fill(const Colour& c);
  /** Soft sample at u, v in 0..1: the four nearest points, weighed by how solid they are. */
  Colour sample(double u, double v, bool aroundX = false) const;
};
/** Half the size, for pictures seen from far away. */
Image halved(const Image& image);

struct P2 { double x = 0, y = 0; };
/** An outline: closed or open runs of points. */
struct Path {
  struct Run { std::vector<P2> p; bool closed = false; };
  std::vector<Run> runs;
  /** From drawing commands: M L H V C Q A Z and their relative forms. */
  static Path parse(const std::string& commands, double detail = 1);
  void add(std::vector<P2> points, bool closed) { runs.push_back({ std::move(points), closed }); }
};
/** Place, turn and stretch, for points. */
struct Affine {
  double a = 1, b = 0, c = 0, d = 1, e = 0, f = 0; // x' = a x + c y + e; y' = b x + d y + f
  P2 operator()(P2 p) const { return { a * p.x + c * p.y + e, b * p.x + d * p.y + f }; }
  Affine operator*(const Affine& o) const { return { a * o.a + c * o.b, b * o.a + d * o.b, a * o.c + c * o.d, b * o.c + d * o.d, a * o.e + c * o.f + e, b * o.e + d * o.f + f }; }
  static Affine move(double x, double y) { return { 1, 0, 0, 1, x, y }; }
  static Affine scale(double x, double y) { return { x, 0, 0, y, 0, 0 }; }
  static Affine turn(double r) { return { std::cos(r), std::sin(r), -std::sin(r), std::cos(r), 0, 0 }; }
};

/** The letters of one font. */
struct Font {
  struct Glyph { double width = 0; Path path; bool drawn = false; }; // in thousandths of the size
  double ascent = 1000, descent = 200, capital = 700;
  std::unordered_map<uint32_t, Glyph> glyphs;
  const Glyph& glyph(uint32_t code) const;
};
/** Every font by name: text, bold, heavy, slant, serif, script, mono. */
class Fonts {
public:
  bool load(const std::string& letters);
  const Font& get(const std::string& name) const;
  /** How wide a line is at this size. */
  double width(const std::string& font, const std::string& text, double size, double spacing = 0) const;
private:
  std::map<std::string, Font> fonts; Font none;
};
extern Fonts fonts;
/** One letter of UTF-8 text; moves i past it. */
uint32_t nextCode(const std::string& text, size_t& i);

enum class Align { Left, Centre, Right };
class Painter {
public:
  explicit Painter(Image& target) : im(target) { clip[2] = target.w; clip[3] = target.h; }
  int width() const { return im.w; }
  Affine now;                           // where shapes go
  double alpha = 1;
  bool erase = false;                   // rub out instead of painting
  void clipTo(double x, double y, double w, double h);
  void fill(const Path& path, const Colour& c, bool evenOdd = false);
  void stroke(const Path& path, double width, const Colour& c, bool sharp = false);
  void rect(double x, double y, double w, double h, const Colour& c);
  void line(P2 a, P2 b, double width, const Colour& c);
  void disc(double x, double y, double r, const Colour& c);
  /** Letters with y at the middle of the capitals. Returns the width. */
  double text(const std::string& font, const std::string& s, double x, double y, double size, const Colour& c, Align align = Align::Left, double spacing = 0, double outline = 0, const Colour& edge = {});
  void image(const Image& src, double x, double y, double w, double h);
private:
  void cover(const std::vector<Path::Run>& shape, const Colour& c, bool evenOdd);
  Image& im; double clip[4] = { 0, 0, 0, 0 };
};

/** How much of each pixel of a w x h box a shape covers (0..255). */
std::vector<uint8_t> coverage(const Path& path, int w, int h, bool evenOdd = false);

} // namespace fsh
