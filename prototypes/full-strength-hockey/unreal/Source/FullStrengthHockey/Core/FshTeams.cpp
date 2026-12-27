// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#include "FshTeams.h"
#include "FshMath.h"
#include <set>

namespace fsh {

namespace {

const char* const kFirst[] = {
  "Aarne", "Abel", "Anders", "Anton", "Arlo", "Bastien", "Beck", "Bram", "Caleb", "Cas", "Colby", "Dario", "Davin",
  "Eero", "Eli", "Emeric", "Evan", "Felix", "Finn", "Florian", "Gael", "Garrick", "Hale", "Hugo", "Ilya", "Imre",
  "Ivo", "Jarek", "Jasper", "Joel", "Jonas", "Kade", "Kasper", "Koji", "Lars", "Leif", "Lev", "Linus", "Luc", "Mads",
  "Marek", "Mateo", "Mikko", "Milan", "Nico", "Niilo", "Noel", "Olin", "Oren", "Otto", "Pavel", "Per", "Quentin",
  "Rafe", "Remy", "Rhys", "Roan", "Rune", "Sami", "Sean", "Soren", "Stellan", "Tadeo", "Tarek", "Teo", "Timo",
  "Tobin", "Tomas", "Ulric", "Vance", "Viggo", "Wes", "Wyatt", "Yann", "Yuri", "Zane", "Ziggy",
};
const char* const kLast[] = {
  "Penhallow", "Thackery", "Brackwell", "Dunmoor", "Haskett", "Marrick", "Quillan", "Redfearn", "Tolliver",
  "Underhay", "Wexcombe", "Yarwood", "Ashdown", "Birchall", "Eddowes", "Fennimore", "Garroway", "Jessop", "Kettering",
  "Larkspur", "Nettles", "Pemberley", "Rainsford", "Treadgold", "Vickery", "Wainscott", "Stenholt", "Nyborg",
  "Granfelt", "Aldersen", "Rautamaa", "Virtala", "Hakkola", "Lindgard", "Sjovik", "Torvaldsen", "Hallsten",
  "Norrgard", "Soderholt", "Brannvik", "Isaksby", "Petrasek", "Hrubesh", "Zelenka", "Mirovny", "Kolenko", "Varhola",
  "Sokolnik", "Bartosik", "Novosad", "Kucharz", "Tomasik", "Yarovoy", "Orlansky", "Kasprow", "Beaulac", "Thibodet",
  "Delacourt", "Charbonnel", "Desmarchais", "Fontenelle", "Grandmaison", "Marchessac", "Duquesnel", "Gauthreaux",
  "Levasson", "Okonjo", "Adeyinka", "Nakashiro", "Moradian", "Castellane", "Marchetta", "Ferranti", "Tamihana",
  "Corrow", "Strandby", "Oakhurst", "Bexhill", "Harrowgate", "Inglewood", "Kestevan", "Lowick", "Merriden",
  "Northcote", "Oxley", "Purslow", "Rookwood", "Saltmarsh", "Tilbrook", "Umberfield", "Vantongeren", "Winterbourne",
  "Yellowlees", "Zandstra", "Blaskovar", "Cerny-Holt", "Dragoslav", "Ekelmark", "Fjeldmark", "Gudbrandt", "Holmvik",
  "Ivarson", "Jorvik", "Kjellmar", "Lysgaard", "Mortenby", "Nordstrand", "Ostbye", "Pihlaja", "Raskov", "Salvarsen",
  "Tuominiemi", "Uusikangas", "Vestergren", "Wendelboe", "Aubertin", "Bellegarde", "Clairmond", "Dauphinel",
  "Escoffery", "Gravelot", "Hennequin",
};

/** What kind of player: added to his line's level. */
Attributes kindOf(const std::string& kind) {
  Attributes a;
  if (kind == "sniper") { a.shot += 0.16; a.acc += 0.18; a.hands += 0.06; a.pass -= 0.06; a.strength -= 0.05; a.disc += 0.05; return a; }
  if (kind == "maker") { a.pass += 0.18; a.sense += 0.16; a.hands += 0.12; a.shot -= 0.05; a.strength -= 0.10; a.disc += 0.10; return a; }
  if (kind == "power") { a.strength += 0.18; a.balance += 0.16; a.shot += 0.06; a.speed -= 0.06; a.aggr += 0.14; a.disc -= 0.08; return a; }
  if (kind == "flyer") { a.speed += 0.18; a.accel += 0.16; a.edges += 0.12; a.strength -= 0.12; a.acc -= 0.04; return a; }
  if (kind == "twoway") { a.stick += 0.12; a.sense += 0.10; a.draw += 0.12; a.stamina += 0.10; a.disc += 0.12; return a; }
  if (kind == "grinder") { a.strength += 0.12; a.aggr += 0.22; a.stamina += 0.10; a.hands -= 0.14; a.acc -= 0.10; a.disc -= 0.16; return a; }
  if (kind == "mover") { a.pass += 0.16; a.speed += 0.10; a.sense += 0.12; a.shot += 0.06; a.strength -= 0.08; return a; }
  if (kind == "wall") { a.strength += 0.16; a.stick += 0.14; a.balance += 0.16; a.speed -= 0.08; a.hands -= 0.12; a.aggr += 0.10; return a; }
  return a;
}
double Attributes::* const kKeys[] = {
  &Attributes::speed, &Attributes::accel, &Attributes::edges, &Attributes::hands, &Attributes::shot, &Attributes::acc, &Attributes::pass, &Attributes::stick,
  &Attributes::strength, &Attributes::balance, &Attributes::stamina, &Attributes::sense, &Attributes::draw, &Attributes::aggr, &Attributes::disc
};

using Kinds = std::vector<const char*>;

/** Fills one club after another from one stream, so that nobody shares a name. */
struct Maker {
  Random r{ 71993 };
  std::vector<std::string> pool{ std::begin(kLast), std::end(kLast) };
  std::set<std::string> taken;
  std::set<int> used;

  std::string lastName() { const int i = r.index(pool.size()); std::string s = pool[i]; pool.erase(pool.begin() + i); return s; }
  std::string firstName() {
    for (;;) {
      const std::string f = kFirst[r.index(std::size(kFirst))];
      if (taken.insert(f + std::to_string(pool.size() % 7)).second) return f;
    }
  }
  int number(double lo, double hi) {
    for (;;) { const int n = static_cast<int>(std::floor(r.range(lo, hi))); if (n != 99 && n != 66 && used.insert(n).second) return n; }
  }

  PlayerInfo skater(const Club& club, Slot pos, double level, const Kinds& kinds) {
    PlayerInfo p; p.pos = pos; p.kind = kinds[r.index(kinds.size())];
    const Attributes add = kindOf(p.kind);
    for (double Attributes::* k : kKeys) p.a.*k = clampd(level + club.rate + add.*k + r.norm() * 0.055, 0.2, 0.98);
    if (pos != Slot::C) p.a.draw = clampd(p.a.draw - 0.25, 0.1, 0.8);
    const double u = r.next();
    p.hand = pos == Slot::LD || pos == Slot::LW ? (u < 0.86 ? 1 : -1) : pos == Slot::RD ? (u < 0.9 ? -1 : 1) : (u < 0.62) == (pos == Slot::RW) ? -1 : 1;
    p.weight = clampd(0.35 + (p.a.strength - 0.55) * 1.1 + r.norm() * 0.12, 0, 1);
    p.number = isDefence(pos) ? number(2, 60) : number(8, 98);
    p.first = firstName(); p.last = lastName();
    p.size = 0.965 + 0.055 * p.weight + r.range(0, 0.03);
    return p;
  }
  /** Two goalies with two temperaments: one still and economical, one all reflexes. */
  PlayerInfo goalie(const Club& club, int i, bool calm) {
    PlayerInfo p; p.pos = Slot::G; p.acrobat = !calm;
    const double base = i ? 0.60 : 0.70;
    const auto set = [&](double Attributes::* k, double add) { p.a.*k = clampd(base + club.rate + add + r.norm() * 0.04, 0.3, 0.98); };
    if (calm) { set(&Attributes::angle, 0.16); set(&Attributes::rebound, 0.16); set(&Attributes::agility, 0.02); set(&Attributes::reflex, 0.02); set(&Attributes::glove, 0.03); set(&Attributes::puck, 0.14); }
    else { set(&Attributes::agility, 0.17); set(&Attributes::reflex, 0.15); set(&Attributes::glove, 0.12); set(&Attributes::angle, -0.03); set(&Attributes::rebound, -0.05); set(&Attributes::puck, 0.0); }
    p.number = number(29, 41);
    p.first = firstName(); p.last = lastName();
    p.hand = r.next() < 0.88 ? 1 : -1;
    p.size = 1.0 + r.range(0, 0.04);
    return p;
  }
};

double overall(const PlayerInfo& p) { return (p.a.speed + p.a.hands + p.a.shot + p.a.acc + p.a.pass + p.a.stick + p.a.strength + p.a.sense) / 8; }

std::vector<Club> makeClubs() {
  std::vector<Club> list;
  const auto add = [&](const char* id, const char* city, const char* name, const char* crest, double rate, double press, const Kit& home, const Kit& away) {
    Club c{}; c.key = c.id = id; c.city = city; c.name = name; c.crest = crest; c.rate = rate; c.press = press; c.home = home; c.away = away; list.push_back(c);
  };
  add("PVB", "Port Varen", "Breakers", "wave", 0.03, 0.55,
    { 0x0c2146, 0x8fd3ee, 0xf5f8fa, 0x0a1a38, 0x8fd3ee, 0x0c2146, 0x0c2146, 0x8fd3ee, 0xf5f8fa, 0x8fd3ee },
    { 0xf1f4f6, 0x0c2146, 0x8fd3ee, 0x0a1a38, 0x8fd3ee, 0xf1f4f6, 0x0c2146, 0xf1f4f6, 0x0c2146, 0x8fd3ee });
  add("KFF", "Kessel Falls", "Foundry", "anvil", 0.02, 0.72,
    { 0x26282b, 0xf07a1f, 0xefe6d2, 0x1a1b1e, 0xf07a1f, 0x26282b, 0x1f2023, 0xf07a1f, 0xefe6d2, 0xf07a1f },
    { 0xf0e9d8, 0x26282b, 0xf07a1f, 0x1a1b1e, 0xf07a1f, 0xf0e9d8, 0x1f2023, 0xf07a1f, 0x26282b, 0xf07a1f });
  add("BBL", "Boreal Bay", "Lynx", "lynx", 0.0, 0.50,
    { 0x0f3d2a, 0xd9a92c, 0xf3f3ec, 0x0c3022, 0xd9a92c, 0x0f3d2a, 0x0f3d2a, 0xd9a92c, 0xf3f3ec, 0xd9a92c },
    { 0xf3f3ec, 0x0f3d2a, 0xd9a92c, 0x0c3022, 0xd9a92c, 0xf3f3ec, 0x0f3d2a, 0xf3f3ec, 0x0f3d2a, 0xd9a92c });
  add("ASH", "Ashgrove", "Stags", "stag", 0.01, 0.42,
    { 0x6a1220, 0xc3c8cd, 0xf4f1ee, 0x2a0a10, 0xc3c8cd, 0x6a1220, 0x6a1220, 0xc3c8cd, 0xf4f1ee, 0xc3c8cd },
    { 0xf2f0ee, 0x6a1220, 0xaeb4ba, 0x2a0a10, 0xc3c8cd, 0xf2f0ee, 0x6a1220, 0xf2f0ee, 0x6a1220, 0xaeb4ba });
  add("STA", "Saint-Aurel", "Lanterns", "lantern", -0.01, 0.60,
    { 0x3d1c63, 0xf3a72e, 0xf6f1e6, 0x2b1247, 0xf3a72e, 0x3d1c63, 0x3d1c63, 0xf3a72e, 0xf6f1e6, 0xf3a72e },
    { 0xf5f1e8, 0x3d1c63, 0xf3a72e, 0x2b1247, 0xf3a72e, 0xf5f1e8, 0x3d1c63, 0xf3a72e, 0x3d1c63, 0xf3a72e });
  add("DSK", "Duskmere", "Owls", "owl", -0.02, 0.46,
    { 0x12161a, 0x17a59b, 0xdfe7e8, 0x0d1013, 0x17a59b, 0x12161a, 0x12161a, 0x17a59b, 0xe8eeee, 0x17a59b },
    { 0xeef2f2, 0x12161a, 0x17a59b, 0x0d1013, 0x17a59b, 0xeef2f2, 0x12161a, 0x17a59b, 0x12161a, 0x17a59b });

  Maker m;
  for (int t = 0; t < kClubs; t++) {
    Club& c = list[t]; m.used.clear();
    const double front[4] = { 0.74, 0.665, 0.60, 0.54 }, back[3] = { 0.70, 0.635, 0.57 };
    for (int i = 0; i < 4; i++) {
      const double l = front[i];
      c.F[i][0] = m.skater(c, Slot::LW, l, i < 2 ? Kinds{ "sniper", "flyer", "power" } : Kinds{ "grinder", "power", "flyer", "twoway" });
      c.F[i][1] = m.skater(c, Slot::C, l + 0.01, i < 2 ? Kinds{ "maker", "twoway" } : Kinds{ "twoway", "grinder", "maker" });
      c.F[i][2] = m.skater(c, Slot::RW, l, i < 2 ? Kinds{ "sniper", "power", "maker" } : Kinds{ "flyer", "grinder", "twoway" });
    }
    for (int i = 0; i < 3; i++) {
      c.D[i][0] = m.skater(c, Slot::LD, back[i], i ? Kinds{ "wall", "twoway" } : Kinds{ "mover" });
      c.D[i][1] = m.skater(c, Slot::RD, back[i], Kinds{ "wall", "mover", "twoway" });
    }
    for (int i = 0; i < 2; i++) c.G[i] = m.goalie(c, i, (i + t) % 2 == 0);
    // ten faces shared out so that nobody skates beside his double
    int i = 0;
    const auto place = [&](PlayerInfo& p) { p.face = (i * 3 + t * 4 + (i > 9 ? 1 : 0)) % 10; p.team = t; i++; };
    for (auto& l : c.F) for (PlayerInfo& p : l) place(p);
    for (auto& l : c.D) for (PlayerInfo& p : l) place(p);
    for (PlayerInfo& p : c.G) place(p);
    c.F[0][1].letter = 'C'; c.F[1][0].letter = c.D[0][0].letter = 'A'; // a captain and two alternates
    for (int l = 0; l < 3; l++) for (const PlayerInfo& p : c.F[l]) c.attack += (p.a.shot + p.a.acc + p.a.hands + p.a.speed) / 4;
    c.attack /= 9;
    for (const auto& l : c.D) for (const PlayerInfo& p : l) c.defence += overall(p);
    c.defence /= 6;
    const Attributes& g = c.G[0].a; c.goal = (g.agility + g.reflex + g.angle + g.glove + g.rebound) / 5;
  }
  return list;
}

} // namespace

std::vector<const PlayerInfo*> Club::all() const {
  std::vector<const PlayerInfo*> list;
  for (const auto& l : F) for (const PlayerInfo& p : l) list.push_back(&p);
  for (const auto& l : D) for (const PlayerInfo& p : l) list.push_back(&p);
  for (const PlayerInfo& p : G) list.push_back(&p);
  return list;
}

std::vector<Club>& clubs() { static std::vector<Club> list = makeClubs(); return list; }

std::string shortName(const PlayerInfo& p) { return p.first.substr(0, 1) + ". " + p.last; }

PlayerInfo officialInfo(int i) {
  static const int faces[4] = { 2, 7, 5, 9 };
  PlayerInfo p; p.number = 11 + i * 7; p.pos = Slot::Official; p.hand = 1; p.weight = 0.4; p.size = 0.98 + 0.01 * i; p.face = faces[i];
  p.a.speed = 0.62; p.a.accel = 0.6; p.a.edges = 0.7; p.a.hands = 0.5; p.a.stamina = 1; p.a.balance = 0.7; p.a.strength = 0.5;
  return p;
}

} // namespace fsh
