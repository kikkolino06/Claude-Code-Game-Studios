// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// What a person has made their own (masks, pads, clubs, logos), and every picture the players and the
// building wear: crests, jerseys, names and numbers, equipment, sticks, masks, the ice and the screens.
#include "../Core/FshMatch.h"
#include "FshPaint.h"

namespace fsh {

// ---- drawings (FshShapes.cpp) ------------------------------------------------------------------------------
struct CrestShape { const char* name; const char* edge; struct Part { const char* path; char colour; bool mirrored; }; std::vector<Part> parts; };
const std::vector<CrestShape>& crestShapes();
extern const char* const kDigits[10];
struct MaskShape { const char* key; const char* name; const char* path; };
const std::vector<MaskShape>& maskShapes();
/** The stripes a club's jersey is cut with: from the edge, width, 0 second colour or 1 thin line. */
struct JerseyCut { const char* club; struct Band { double at, width; int colour; }; std::vector<Band> hem, arm; int yoke, slash; };
const std::vector<JerseyCut>& jerseyCuts();

// ---- what is kept ----------------------------------------------------------------------------------------------
struct Layer {
  enum Kind { Crest, Text, Shape, Logo } kind = Crest;
  double a = 62, e = 8, size = 26, turn = 0, wide = 1, alpha = 1, bend = 0; // a: degrees round the mask, 0 is the front, + his left; e: degrees up; size: half its width
  bool both = true, flip = false, hidden = false, outlined = true;
  std::string what, font = "slant";     // the club, the words, the shape or the logo
  uint32_t colour = 0xffffff, edge = 0x101318;
  bool operator==(const Layer&) const = default;
};
struct Mask {
  int pattern = 0; double scale = 1; uint32_t colours[3] = { 0xffffff, 0x101318, 0xc8102e }, cage = 0xd5dbe0; std::string finish = "gloss", wires = "bars"; std::vector<Layer> layers;
  bool operator==(const Mask&) const = default;
};
/** A goalie's own colours for his pads and gloves, by the names of their parts. */
struct GoalieGear { std::string design; std::map<std::string, uint32_t> parts; bool operator==(const GoalieGear&) const = default; };
struct ClubChange { std::string id, city, name, crest; std::map<std::string, uint32_t> home, away; bool operator==(const ClubChange&) const = default; };
struct OwnLogo { std::string id, name; Image image; int version = 0; };

/** Everything a person made, laid over the clubs as they came. */
class Wardrobe {
public:
  std::vector<OwnLogo> logos;
  std::map<std::string, ClubChange> changes;
  std::map<std::string, Mask> masks; std::map<std::string, GoalieGear> gears; // by "KEY-goalie"
  const Image* logo(const std::string& id) const;
  OwnLogo& addLogo(const std::string& name, const Image& image);
  void dropLogo(const std::string& id);
  /** Put the changes on the clubs. Call it after any change. */
  void dress();
  Mask maskOf(int club, int goalie) const;
  void setMask(int club, int goalie, const Mask& m);
  GoalieGear gearOf(int club, int goalie) const;
  void setGear(int club, int goalie, const GoalieGear& g);
  static Mask bornMask(int club, int goalie);
  static std::string bornDesign(int club, int goalie);
  const std::vector<Club>& born() const;
  /** Everything but the logos' pictures, as text; and back. */
  std::string save() const;
  void load(const std::string& text);
};
extern Wardrobe wardrobe;
uint32_t* kitPart(Kit& k, const std::string& part);

struct Choice { const char* key; const char* name; };
extern const std::vector<Choice> kLetters, kWires, kPads;
struct Finish { const char* key; const char* name; double rough, metal, flake; };
extern const std::vector<Finish> kFinishes;
const Finish& finishOf(const std::string& key);
constexpr int kPatterns = 16;
extern const char* const kPatternNames[kPatterns];

// ---- pictures ------------------------------------------------------------------------------------------------------
void drawCrest(Painter& p, const std::string& crest, const Kit& kit, double x, double y, double r, std::optional<uint32_t> line = std::nullopt);
void drawDigits(Painter& p, const std::string& digits, double x, double y, double h, const Colour& fill, const Colour& edge, double width);
Image crestPicture(const std::string& crest, const Kit& kit, int size);
/** The colour that stands for a club on the screen. */
inline uint32_t strong(const Kit& k) { return lum(k.base) > 0.55 ? k.trim : k.base; }

/** Pictures that come with the game (Content/Data), loaded once. */
struct Supplies {
  std::function<bool(const std::string& name, std::string& bytes)> read;
  const Image& picture(const std::string& name);
private:
  std::map<std::string, Image> kept;
};
extern Supplies supplies;
bool decodeQoi(const std::string& bytes, Image& out);
std::string encodeQoi(const Image& image);
/** Bytes as letters that any text file can hold, and back. */
std::string toText(const std::string& bytes);
std::string fromText(const std::string& text);

/** A club's jersey, without names. */
Image jerseyPicture(const Club& club, const Kit& kit, bool goalie);
/** Names and numbers of a club, a cell for each man, 4 across and 5 down: red is the fill, green the outline. */
Image numbersPicture(const Club& club, int size = 2048);
struct Cell { double x, y, w, h; };
inline Cell numberCell(int i) { return { (i % 4) / 4.0, (i / 4) / 5.0, 0.25, 0.2 }; }
/** Pants, gloves, socks and skates; for goalies the pads too. Where the mask's own paint goes, alpha is 0. */
Image gearPicture(const Kit& kit, bool goalie, const GoalieGear* own = nullptr, const std::string& design = "bands", uint32_t cage = 0xcdd3d8);
/** The colours of a goalie's pads as they are now, by part. */
std::map<std::string, uint32_t> gearColours(const Kit& kit, bool goalie);
constexpr int kDecks = 5;
Image stickPicture(int deck);
Image goalieStickPicture(const Kit& kit);
/** The ice of a home club with all its lines, 64 x 32 metres. rows: paint only these, so several can work at once. */
void icePicture(Image& out, const Club& home, const std::string& arena, int from, int to);
/** The art of the home club that lies under the ice; make it once, before icePicture. */
Image iceArt(const Club& home, const std::string& arena, int width = 2048);
/** bare: without the lines, for whoever draws those himself. */
void iceRows(Image& out, const Image& art, int from, int to, bool bare = false);

struct BigMessage { std::string text, sub; int team = 0; double until = -1; };
Image scoreboardPicture(const Match& W, const std::string& arena, const BigMessage* big, double t);
Image ribbonPicture(const Match& W);
/** One of the six banners that hang from the home club's roof. */
constexpr int kBanners = 6;
Image bannerPicture(const Club& home, int i);

/** The photographer's grey paper behind a goalie in the mask studio. */
Image paperPicture();

// ---- the mask shop ------------------------------------------------------------------------------------------------------
/** One point of a pattern: d is the way out from the middle of the head, in the mask's own space. */
Colour patternAt(const Mask& m, const Vec3& d, double fine);
/** A layer's picture; wide: its width over its height. */
struct LayerArt { Image image; double wide = 1; };
LayerArt layerArt(const Layer& l, int club, int px = 512);
/** Paint a mask as a map of the head: across is once round from the back, up is from chin to crown. rows as for the ice. */
struct MaskJob { Mask mask; struct Put { LayerArt art; double a, e, turn, mirror, w, h, alpha; }; std::vector<Put> puts; };
MaskJob maskJob(const Mask& m, int club);
/** quick: with rougher edges, for while it is being changed. */
void maskRows(Image& out, const MaskJob& job, int from, int to, bool quick = false);
/** Run f(from, to) over n rows on several threads. */
void parallelRows(int n, const std::function<void(int, int)>& f);

} // namespace fsh
