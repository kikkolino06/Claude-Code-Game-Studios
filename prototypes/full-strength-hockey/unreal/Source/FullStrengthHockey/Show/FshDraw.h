// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// Everything on the screen is triangles over one picture that holds the letters, crests and small pictures
// in the sizes they are needed. The engine only has to draw that list.
#include "FshPaint.h"

namespace fsh {

struct Corner { float x, y, u, v; Colour c; };

/** The one picture. Filled as things are asked for; `dirty` is the part that changed since the engine last took it. */
class Atlas {
public:
  static constexpr int kSize = 2048;
  Atlas() : image(kSize, kSize) { clear(); }
  struct Spot { int x = 0, y = 0, w = 0, h = 0; double left = 0, top = 0; uint64_t made = 0; };
  const Spot& glyph(const std::string& font, uint32_t code, int size10);
  /** A small picture by name, painted anew when its version changes. */
  const Spot& sprite(const std::string& name, int w, int h, uint64_t version, const std::function<void(Painter&)>& paint);
  void clear();
  bool full = false;                      // too much for one picture: start over before the next frame
  Image image; int dirty[4] = { 0, 0, 0, 0 };
  bool changed() const { return dirty[2] > dirty[0]; }
  void taken() { dirty[0] = dirty[1] = kSize; dirty[2] = dirty[3] = 0; }
private:
  bool place(int w, int h, Spot& s);
  void touch(const Spot& s);
  int shelfX = 0, shelfY = 0, shelfH = 0; std::unordered_map<std::string, Spot> sprites; std::unordered_map<uint64_t, Spot> glyphs;
};

class Draw {
public:
  Atlas atlas; std::vector<Corner> list;  // three corners a triangle
  double W = 1920, H = 1080, rem = 20;     // the screen in pixels, and the size everything is measured in
  double alpha = 1, dx = 0, dy = 0;        // fades and slides
  void begin(double width, double height);
  void clipTo(double x, double y, double w, double h) { clip[0] = x; clip[1] = y; clip[2] = x + w; clip[3] = y + h; }
  void clipOff() { clipTo(-1e6, -1e6, 2e6, 2e6); }
  void rect(double x, double y, double w, double h, const Colour& c) { shade(x, y, w, h, c, c, c, c); }
  /** Colours at the corners: upper left, upper right, lower right, lower left. */
  void shade(double x, double y, double w, double h, const Colour& ul, const Colour& ur, const Colour& lr, const Colour& ll);
  void frame(double x, double y, double w, double h, double wide, const Colour& c);
  /** A soft shadow round a box. */
  void shadow(double x, double y, double w, double h, double blur, double strength);
  void round(double x, double y, double w, double h, double r, const Colour& c);
  void disc(double x, double y, double r, const Colour& c) { round(x - r, y - r, 2 * r, 2 * r, r, c); }
  void ring(double x, double y, double r, double wide, const Colour& c, double from = 0, double part = 1);
  /** A leaning band, for the wipe. */
  void lean(double x, double y, double w, double h, double slant, const Colour& c);
  /** y is the middle of the capitals. Returns the width. */
  double text(const std::string& font, const std::string& s, double x, double y, double size, const Colour& c, Align align = Align::Left, double spacing = 0);
  /** As wide as fits: the size shrinks if it must. */
  double fit(const std::string& font, const std::string& s, double x, double y, double size, double most, const Colour& c, Align align = Align::Left) { const double w = fonts.width(font, s, size); return text(font, s, x, y, w > most ? size * most / w : size, c, align); }
  /** Words over several lines; *bold* and [key] are understood. y is the top. Returns the height; paint = false only measures. */
  double words(const std::string& s, double x, double y, double wide, double size, const Colour& c, double line = 1.3, bool paint = true);
  double widest = 0;                       // how wide the last words came out
  double key(const std::string& s, double x, double y, double size);   // a key cap, centred on y
  void sprite(const std::string& name, uint64_t version, double x, double y, double w, double h, const std::function<void(Painter&)>& paint, const Colour& tint = { 1, 1, 1 }, double detail = 1);
private:
  void put(double x0, double y0, double x1, double y1, double u0, double v0, double u1, double v1, const Colour* c);
  void tri(P2 a, P2 b, P2 c, const Colour& ca, const Colour& cb, const Colour& cc);
  double clip[4] = { -1e6, -1e6, 1e6, 1e6 };
};

} // namespace fsh
