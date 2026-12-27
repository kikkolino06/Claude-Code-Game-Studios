// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// The mask studio: paint a goalie's mask, put crests, words, numbers and own logos on it, draw a logo or
// bring in a picture, colour the pads and gloves, and dress the club. The goalie stands beside the panel and
// wears every change at once.
#include "FshShow.h"

namespace fsh {

/** What logos are drawn on: 512 points each way, with nothing behind the paint. */
class Board {
public:
  static constexpr int kSize = 512;
  Image picture{ kSize, kSize }; int version = 1;
  std::string tool = "brush", name = "My logo", id; double size = 18; uint32_t colour = 0xc8102e; bool mirror = false;
  /** The pointer goes down, moves and comes up again, in the board's own points. */
  void press(P2 at);
  void move(P2 at);
  void lift();
  /** The board with the line, box or oval that is being pulled out right now. */
  Image seen() const;
  void undo();
  void wipe();
  /** Take away the plain colour round a picture. */
  void cutOut();
  /** Start over from another picture, as large as fits. */
  void bring(const Image& from);
  void remember();
  bool blank() const;
  /** What was drawn, cut close and centred. */
  Image trimmed() const;
private:
  struct Bounds { int x0 = kSize, y0 = kSize, x1 = -1, y1 = -1; }; Bounds bounds() const;
  void both(Image& on, const std::function<void(Painter&)>& f) const;
  void stroke(P2 a, P2 b);
  void figure(Image& on, P2 a, P2 b) const;
  /** Everything joined to a point and like it in colour; paint it, or clear it. */
  void flood(P2 from, int reach, const Colour* paint);
  std::vector<Image> steps; std::optional<P2> at, from;
};

class Studio : public Act {
public:
  explicit Studio(Show& of);
  void step(double dt) override;
  void draw(Picture& out, double dt, double aspect) override;
  void words(Ui& ui) override;
  bool act(const Ui::Event& e) override;
  void type(const std::string& letters) override;
  void close() override;
  /** Keep everything; called before it closes. */
  void flush();
  Board board; std::string tab = "paint", focus;     // focus: the box that letters go into

private:
  struct Before { int club, goalie; Mask mask; GoalieGear gear; ClubChange change; };
  struct Pen;                                          // where the next piece of the page goes
  const Club& C() const { return clubs()[static_cast<size_t>(club)]; }
  const Kit& kit() const { return side ? C().away : C().home; }
  Layer* layer() { return sel >= 0 && sel < static_cast<int>(mask.layers.size()) ? &mask.layers[static_cast<size_t>(sel)] : nullptr; }
  void load();
  void cast();
  void touch() { dirty = true; saveIn = 0.5; }
  void remember(const std::string& name);
  void add(Layer l);
  void face(const Layer& l);
  void put(const std::string& path, const std::string& to);
  double* number(const std::string& path);
  uint32_t* colour(const std::string& path);
  std::string* word(const std::string& path);
  std::string label(const Layer& l) const;
  std::string saveLogo();
  void keepLogo(const OwnLogo& l);
  void regear();
  void paintPage(Pen& p);
  void layersPage(Pen& p);
  void drawPage(Pen& p);
  void gearPage(Pen& p);
  void clubPage(Pen& p);
  void turnOrMove(Ui& ui, double edge);
  /** Where a pointer meets the mask: the way out from the middle of the head. */
  std::optional<Vec3> touchAt(double x, double y, double w, double h) const;
  /** Is a spot of the mask inside a layer? 1, -1 for the mirrored one, or 0. */
  static int inside(const Layer& l, const Vec3& p);

  Show& show; int club = 0, goalie = 0, side = 0, sel = 0; Mask mask; GoalieGear gear;
  double yaw = -0.5, yaw0 = 0.75, pitch = 0.06, pitch0 = 0.06, zoom = 1.35, zoom0 = 1, room = 0.4;
  std::vector<Before> undo; std::string lastEdit; double lastAt = -9;
  bool dirty = true; double saveIn = 0, recastIn = 0, fineIn = 0, thumbIn = 0; uint64_t thumbs = 0; Mask thumbMask;
  MaskJob job; Image fine; int fineRow = -1;           // the fine picture grows a band a frame
  struct Grip { double x = 0, y = 0, yaw = 0, pitch = 0; int layer = -1, half = 1; double a = 0, e = 0, a0 = 0, e0 = 0; }; std::optional<Grip> grip;
  bool drawing = false; std::string wasTab, typed; Vec3 mixed;
  std::string mixing, said; double saidT = 0; bool files = false; std::vector<std::string> found; Shot shot; Placed head; Random dice{ 7 }; double wide = 1920, high = 1080;
};

} // namespace fsh
