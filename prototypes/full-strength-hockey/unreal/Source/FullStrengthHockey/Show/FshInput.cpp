// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#include "FshInput.h"

namespace fsh {

const std::vector<KeyMap> kKeysOne = {
  { "up", { "KeyW", "ArrowUp" } }, { "down", { "KeyS", "ArrowDown" } }, { "left", { "KeyA", "ArrowLeft" } }, { "right", { "KeyD", "ArrowRight" } },
  { "shoot", { "Mouse0", "KeyJ" } }, { "pass", { "Mouse2", "KeyK" } }, { "check", { "Space", "KeyL" } }, { "lift", { "KeyE", "KeyI" } }, { "drop", { "KeyF", "KeyO" } }, { "look", { "KeyQ", "KeyU" } },
  { "hustle", { "ShiftLeft", "ShiftRight" } }, { "back", { "KeyC" } }, { "change", { "KeyR" } }, { "pull", { "KeyG" } } };
const std::vector<KeyMap> kKeysLeft = {
  { "up", { "KeyW" } }, { "down", { "KeyS" } }, { "left", { "KeyA" } }, { "right", { "KeyD" } },
  { "shoot", { "KeyF", "Mouse0" } }, { "pass", { "KeyG", "Mouse2" } }, { "check", { "Space" } }, { "lift", { "KeyE" } }, { "drop", { "KeyT" } }, { "look", { "KeyQ" } },
  { "hustle", { "ShiftLeft" } }, { "back", { "KeyC" } }, { "change", { "KeyR" } }, { "pull", { "KeyX" } } };
const std::vector<KeyMap> kKeysRight = {
  { "up", { "ArrowUp" } }, { "down", { "ArrowDown" } }, { "left", { "ArrowLeft" } }, { "right", { "ArrowRight" } },
  { "shoot", { "KeyK", "Numpad1" } }, { "pass", { "KeyL", "Numpad2" } }, { "check", { "Semicolon", "Numpad3" } }, { "lift", { "KeyO", "Numpad5" } }, { "drop", { "KeyI", "Numpad6" } }, { "look", { "KeyU", "Numpad4" } },
  { "hustle", { "ShiftRight", "Numpad0" } }, { "back", { "KeyJ", "Numpad7" } }, { "change", { "BracketLeft", "Numpad9" } }, { "pull", { "BracketRight", "Numpad8" } } };

namespace {
struct Wish { const char* name; bool Input::* field; std::vector<int> buttons; };
const Wish kWishes[] = { { "shoot", &Input::shoot, { 2, 7 } }, { "pass", &Input::pass, { 0 } }, { "check", &Input::check, { 1 } }, { "lift", &Input::lift, { 3 } }, { "drop", &Input::drop, { 5 } }, { "look", &Input::look, { 4 } },
  { "hustle", &Input::hustle, { 6 } }, { "back", &Input::back, { 10 } }, { "change", &Input::change, { 8 } }, { "pull", &Input::pull, { 12 } } };
const std::vector<const char*>& keysOf(const std::vector<KeyMap>& map, const std::string& name) { for (const KeyMap& k : map) if (name == k.name) return k.keys; static const std::vector<const char*> none; return none; }
double dead(double v) { return std::fabs(v) < 0.18 ? 0 : v; }
}

void Controls::press(const std::string& code) {
  if (down.insert(code).second) hit.insert(code);
  if (code.rfind("Mouse", 0) == 0) { device = "mouse"; on = true; }
  else if (code.size() == 4 && code.rfind("Key", 0) == 0 && std::string("JKLIOU").find(code[3]) != std::string::npos) device = "keys";
}
void Controls::point(double nx, double ny) {
  const double gone = std::fabs(nx - x) + std::fabs(ny - y); if (gone < 0.5) return;
  if (gone > 3) { if (device != "mouse" && gone < 14) { x = nx; y = ny; return; } moved = true; idle = 0; on = true; device = "mouse"; }
  x = nx; y = ny;
}
void Controls::pad(int i, const Gamepad& s) {
  if (i >= static_cast<int>(pads.size())) pads.resize(static_cast<size_t>(i) + 1);
  Gamepad& w = pads[static_cast<size_t>(i)]; for (int n = 0; n < 16; n++) if (s.button[n] && !w.button[n]) { padHit.insert(n); device = "pad"; }
  if (hyp(s.lx, s.ly) > 0.5) device = "pad"; w = s;
}

void Controls::fill(User& u, const Hands& o) const {
  Input& i = u.in; const std::vector<KeyMap>& k = *o.map;
  double sx = (any(keysOf(k, "right")) ? 1 : 0) - (any(keysOf(k, "left")) ? 1 : 0), sy = (any(keysOf(k, "up")) ? 1 : 0) - (any(keysOf(k, "down")) ? 1 : 0); const double l = hyp(sx, sy); if (l > 1) { sx /= l; sy /= l; }
  for (const Wish& w : kWishes) i.*w.field = any(keysOf(k, w.name));
  double rx = 0, ry = 0;
  if (o.pad >= 0 && o.pad < static_cast<int>(pads.size())) {
    const Gamepad& p = pads[static_cast<size_t>(o.pad)]; const double ax = dead(p.lx), ay = dead(p.ly); if (ax != 0 || ay != 0) { sx = ax; sy = ay; }
    rx = dead(p.rx); ry = dead(p.ry); for (const Wish& w : kWishes) for (const int b : w.buttons) if (p.button[b]) i.*w.field = true;
  }
  const double sn = std::sin(o.heading), cs = std::cos(o.heading); i.x = sn * sy - cs * sx; i.z = cs * sy + sn * sx; i.hasAim = i.hasNet = i.moved = false;
  if ((rx != 0 || ry != 0) && u.p) { i.hasAim = true; i.aimX = u.p->x + (sn * ry - cs * rx) * 9; i.aimZ = u.p->z + (cs * ry + sn * rx) * 9; i.moved = true; return; }
  if (!o.mouse || device != "mouse" || !on || !o.ray) return;
  // the pointer on the ice, or on the goal mouth when it covers it
  const Vec3& e = o.ray->o; const Vec3& d = o.ray->d; i.moved = moved; const double gx = orOne(o.dir) * rink::GOAL; double t = std::fabs(d.x) > 1e-4 ? (gx - e.x) / d.x : -1;
  if (t > 0) { const double gy = e.y + d.y * t, gz = e.z + d.z * t; if (std::fabs(gz) < rink::POST + 0.32 && gy > -0.12 && gy < rink::BAR + 0.35) { i.hasNet = true; i.netZ = clampd(gz, -1.12, 1.12); i.netY = clampd(gy, 0.03, 1.42); } }
  i.hasAim = true;
  if (d.y < -0.002) { t = -e.y / d.y; i.aimX = clampd(e.x + d.x * t, -40, 40); i.aimZ = clampd(e.z + d.z * t, -30, 30); } else { i.aimX = e.x + d.x * 40; i.aimZ = e.z + d.z * 40; }
}

void Controls::pointer(double W, double H, double out[2]) const {
  out[0] = out[1] = 0; if (device != "mouse" || !on) return;
  out[0] = clampd(x / maxd(1, W) * 2 - 1, -1, 1); out[1] = -clampd(1 - y / maxd(1, H) * 2, -1, 1);
}

} // namespace fsh
