// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#include "FshSound.h"
#include <algorithm>
#include <cstring>

namespace fsh {

bool readWav(const std::vector<uint8_t>& f, Clip& out) {
  const auto u32 = [&](size_t i) { return static_cast<uint32_t>(f[i]) | static_cast<uint32_t>(f[i + 1]) << 8 | static_cast<uint32_t>(f[i + 2]) << 16 | static_cast<uint32_t>(f[i + 3]) << 24; };
  const auto u16 = [&](size_t i) { return static_cast<int>(f[i] | f[i + 1] << 8); };
  if (f.size() < 44 || std::memcmp(f.data(), "RIFF", 4) != 0 || std::memcmp(f.data() + 8, "WAVE", 4) != 0) return false; bool fmt = false;
  for (size_t i = 12; i + 8 <= f.size();) {
    const size_t n = u32(i + 4), at = i + 8;
    if (std::memcmp(&f[i], "fmt ", 4) == 0 && at + 16 <= f.size()) { if (u16(at) != 1 || u16(at + 14) != 16) return false; out.channels = u16(at + 2); out.rate = static_cast<int>(u32(at + 4)); fmt = true; }
    else if (std::memcmp(&f[i], "data", 4) == 0) { if (!fmt || out.channels < 1 || out.channels > 2 || out.rate < 1000) return false; const size_t bytes = std::min(n, f.size() - at); out.frames = static_cast<int>(bytes / 2 / static_cast<size_t>(out.channels)); out.data.resize(static_cast<size_t>(out.frames * out.channels)); for (size_t k = 0; k < out.data.size(); k++) out.data[k] = static_cast<int16_t>(u16(at + k * 2)); return out.frames > 1; }
    i = at + n + (n & 1);
  }
  return false;
}

// ---- the mixer --------------------------------------------------------------------------------------------------
Mixer::Mixer(int hz) { setRate(hz); }
void Mixer::setRate(int hz) {
  const std::lock_guard<std::mutex> hold(lock); rate = hz; // an echo as long as a hall's: pipes of different lengths that feed themselves
  const double lengths[] = { 0.0297, 0.0371, 0.0411, 0.0437, 0.0485, 0.0527, 0.0571, 0.0613 }, passes[] = { 0.0050, 0.0017, 0.0126, 0.0100 };
  for (int c = 0; c < 2; c++) {
    comb[c].clear(); pass[c].clear(); for (const double s : lengths) { Line l; l.d.assign(static_cast<size_t>((s + c * 0.0007) * hz) + 1, 0); l.feed = static_cast<float>(std::pow(10.0, -3.0 * s / 1.9)); comb[c].push_back(l); }
    for (const double s : passes) { Line l; l.d.assign(static_cast<size_t>((s + c * 0.0005) * hz) + 1, 0); pass[c].push_back(l); }
  }
  wet = 1; const int n = hz * 2; std::vector<float> in(static_cast<size_t>(n), 0), L(in), Rr(in); in[0] = 1; room(in.data(), L.data(), Rr.data(), n); double e = 0; for (const float v : L) e += static_cast<double>(v) * v; wet = static_cast<float>(0.19 / std::sqrt(maxd(1e-9, e)));
  for (int c = 0; c < 2; c++) { for (Line& l : comb[c]) { std::fill(l.d.begin(), l.d.end(), 0.0f); l.low = 0; } for (Line& l : pass[c]) std::fill(l.d.begin(), l.d.end(), 0.0f); }
}
void Mixer::room(const float* in, float* outL, float* outR, int frames) {
  for (int c = 0; c < 2; c++) {
    float* out = c ? outR : outL;
    for (int i = 0; i < frames; i++) {
      float s = 0; for (Line& l : comb[c]) { const float y = l.d[l.i]; l.low += (y - l.low) * 0.62f; l.d[l.i] = in[i] + l.low * l.feed; if (++l.i == l.d.size()) l.i = 0; s += y; }
      for (Line& l : pass[c]) { const float y = l.d[l.i], x = s + y * 0.5f; l.d[l.i] = x; if (++l.i == l.d.size()) l.i = 0; s = y - x * 0.5f; }
      out[i] += s * wet;
    }
  }
}
void Mixer::play(const Voice& v) { if (!v.clip || v.clip->frames < 2) return; const std::lock_guard<std::mutex> hold(lock); if (!v.loop && list.size() > 48) return; Playing p; p.v = v; p.now = p.aim = v.gain; list.push_back(p); }
void Mixer::level(int id, double gain) { const std::lock_guard<std::mutex> hold(lock); for (Playing& p : list) if (p.v.id == id) p.aim = gain; }
void Mixer::volumes(double a, double i, double c, double m) { const std::lock_guard<std::mutex> hold(lock); all = a; bus[0] = i; bus[1] = c; bus[2] = m; }
int Mixer::voices() const { const std::lock_guard<std::mutex> hold(lock); return static_cast<int>(list.size()); }
void Mixer::organ(const std::vector<Note>& notes, double bpm) {
  const std::lock_guard<std::mutex> hold(lock); double at = clock + 0.05; const double b = 60 / bpm;
  for (const Note& n : notes) { if (!n.rest) tones.push_back({ at, n.beats * b, 220 * std::pow(2.0, n.semitones / 12) }); at += n.beats * b; }
}
void Mixer::render(float* out, int frames) {
  const std::lock_guard<std::mutex> hold(lock); const size_t n = static_cast<size_t>(frames); std::vector<float> dry(n * 2, 0), send(n, 0), wl(n, 0), wr(n, 0);
  for (Playing& p : list) {
    const Clip& c = *p.v.clip; const double step = p.v.pitch * c.rate / rate, a = (clampd(p.v.pan, -1, 1) + 1) * kPi / 4, k = bus[static_cast<int>(p.v.bus)] / 32768.0, gl = std::cos(a) * 1.4142 * k, gr = std::sin(a) * 1.4142 * k; const int16_t* d = c.data.data();
    for (size_t i = 0; i < n; i++) {
      if (p.at >= c.frames - 1) { if (!p.v.loop) { p.done = true; break; } p.at -= c.frames - 1; } const size_t j = static_cast<size_t>(p.at); const double f = p.at - static_cast<double>(j); double l, r;
      if (c.channels == 1) l = r = d[j] + (d[j + 1] - d[j]) * f; else { l = d[j * 2] + (d[j * 2 + 2] - d[j * 2]) * f; r = d[j * 2 + 1] + (d[j * 2 + 3] - d[j * 2 + 1]) * f; }
      p.now += (p.aim - p.now) * 0.0004; l *= gl * p.now; r *= gr * p.now; dry[i * 2] += static_cast<float>(l); dry[i * 2 + 1] += static_cast<float>(r); send[i] += static_cast<float>((l + r) * 0.5 * p.v.send); p.at += step;
    }
  }
  list.erase(std::remove_if(list.begin(), list.end(), [](const Playing& p) { return p.done; }), list.end());
  if (!tones.empty()) { // an organ pipe is a few pure tones
    static const double stops[6][2] = { { 1, 0.30 }, { 2, 0.20 }, { 3, 0.09 }, { 4, 0.10 }, { 0.5, 0.16 }, { 1.498, 0.10 } };
    for (const Tone& t : tones) for (size_t i = 0; i < n; i++) { const double s = clock + static_cast<double>(i) / rate - t.from; if (s < 0 || s >= t.len) continue; const double e = mind(1, s / 0.014) * (s < t.len * 0.86 ? 1 : maxd(0, 1 - (s - t.len * 0.86) / (t.len * 0.12))); double v = 0; for (const auto& q : stops) v += std::sin(kTau * t.hz * q[0] * s) * q[1]; v *= 0.34 * e * bus[2]; dry[i * 2] += static_cast<float>(v); dry[i * 2 + 1] += static_cast<float>(v); send[i] += static_cast<float>(v); }
    const double end = clock + static_cast<double>(frames) / rate; tones.erase(std::remove_if(tones.begin(), tones.end(), [&](const Tone& t) { return t.from + t.len < end; }), tones.end());
  }
  clock += static_cast<double>(frames) / rate; room(send.data(), wl.data(), wr.data(), frames);
  for (size_t i = 0; i < n; i++) { allNow += (all - allNow) * 0.002; const double l = (dry[i * 2] + wl[i]) * allNow, r = (dry[i * 2 + 1] + wr[i]) * allNow; const auto soft = [](double v) { return std::fabs(v) < 0.7 ? v : (v > 0 ? 1 : -1) * (0.7 + 0.3 * std::tanh((std::fabs(v) - 0.7) / 0.3)); }; out[i * 2] = static_cast<float>(soft(l)); out[i * 2 + 1] = static_cast<float>(soft(r)); }
}

// ---- what to play when -----------------------------------------------------------------------------------------------
namespace {
constexpr int kBed = 1;
// organ tunes, written for this game: semitones from A3, beats
struct Tune { double bpm; std::vector<Mixer::Note> notes; };
const std::vector<Tune>& tunes() {
  static const std::vector<Tune> list = {
    { 132, { { 3, 0.5, false }, { 7, 0.5, false }, { 10, 0.5, false }, { 15, 1, false }, { 10, 0.5, false }, { 15, 1.5, false }, { 0, 0.5, true }, { 17, 0.5, false }, { 15, 0.5, false }, { 10, 1, false } } },
    { 118, { { 0, 0.5, false }, { 0, 0.5, false }, { 3, 0.5, false }, { 5, 1, false }, { 3, 0.5, false }, { 7, 0.5, false }, { 5, 0.5, false }, { 3, 1, false }, { 0, 1, false } } },
    { 146, { { 7, 0.5, false }, { 8, 0.5, false }, { 7, 0.5, false }, { 3, 0.5, false }, { 7, 1, false }, { 12, 0.5, false }, { 10, 0.5, false }, { 7, 0.5, false }, { 3, 0.5, false }, { 2, 1, false }, { 3, 1.5, false } } },
    { 104, { { -2, 1, false }, { 2, 0.5, false }, { 5, 0.5, false }, { 10, 1, false }, { 9, 0.5, false }, { 5, 0.5, false }, { 7, 1.5, false } } } };
  return list;
}
}
void Sound::volumes(bool silent) { mixer.volumes(muted || silent ? 0 : tune.volume, tune.iceVolume, tune.crowdVolume, tune.musicVolume * 0.5); }
void Sound::play(const std::string& name, double v, const rink::Spot* at, double pitch, Bus into, double send) {
  const auto c = clips.find(name); if (c == clips.end() || muted) return; Mixer::Voice o; o.clip = &c->second; o.gain = v; o.pitch = pitch; o.bus = into; o.send = send;
  if (at) { const double dx = at->x - ear.x, d = hyp(dx, at->z - ear.z); o.gain *= 1 / (1 + (d / 13) * (d / 13)); o.pan = clampd(dx / 22 * flip, -0.8, 0.8); } if (o.gain >= 0.012) mixer.play(o);
}
void Sound::shout(const Person* p, const std::string& word, double v) {
  if (!p) return; const auto s = saying.find(p->key); if (s != saying.end() && t < s->second.until) return;
  const std::string id = word + std::to_string((p->info ? p->info->number : 1) % 3); const auto c = clips.find(id); const double len = maxd(speech.seconds(id), c == clips.end() ? 0 : static_cast<double>(c->second.frames) / c->second.rate);
  saying[p->key] = { id, t, t + len }; const rink::Spot at{ p->x, p->z }; play(id, v, &at, 1, Bus::Ice, 0.4);
}
bool Sound::mouth(int key, float out[kFaceShapes]) { const auto s = saying.find(key); if (s == saying.end()) return false; if (t < s->second.until && speech.at(s->second.id, t - s->second.from, out)) return true; if (t >= s->second.until) saying.erase(s); return false; }
void Sound::organ(int i) { if (muted || tuneUntil > t) return; const Tune& T = tunes()[static_cast<size_t>(i) % tunes().size()]; mixer.organ(T.notes, T.bpm); double beats = 0; for (const Mixer::Note& n : T.notes) beats += n.beats; tuneUntil = t + beats * 60 / T.bpm + 0.65; }

void Sound::hear(const Fx& e) {
  const rink::Spot spot{ e.x, e.z }; const rink::Spot* at = e.placed ? &spot : nullptr; const double k = e.k, rr = 0.94 + 0.12 * r.next(); const bool big = e.shot == ShotKind::Slap || e.shot == ShotKind::OneTimer;
  switch (e.type) {
    case FxType::Stick: play("stick", 0.16 + 0.38 * k, at, rr); break; case FxType::Pass: play("pass", 0.42, at, rr); break; case FxType::Shot: play(big ? "slap" : "wrist", big ? 1 : 0.7, at, rr); break;
    case FxType::Boards: play("boards", 0.15 + 0.75 * k, at, rr); break; case FxType::Glass: play("glass", 0.2 + 0.7 * k, at, rr); break; case FxType::Post: play("post", 0.5 + 0.6 * k, at, rr); play("ooh", 0.7, nullptr, 1, Bus::Crowd, 0.1); break;
    case FxType::Mesh: play("net", 0.5 * k + 0.2, at, rr); break; case FxType::Ice: play("ice", 0.25 * k, at, rr); break; case FxType::Pad: play("pad", 0.3 + 0.5 * k, at, rr); break; case FxType::Mask: play("mask", 0.7, at, rr); break; case FxType::Glove: play("glove", 0.9, at, rr); break;
    case FxType::Whiff: play("ice", 0.2, at, 1.3); break; case FxType::Slide: play("stop", 0.22, at, 0.8); break; case FxType::Fall: play("fall", 0.7, at, rr); break;
    case FxType::Body: case FxType::Hit: play(e.wall ? "crash" : "body", 0.35 + 0.7 * mind(1, (k > 0 ? k * 5 : 2) / 6), at, rr); break; case FxType::BodyBoards: play("crash", 0.3 + 0.6 * k, at, rr); break;
    case FxType::Whistle: play("whistle", 0.5, nullptr, rr, Bus::Ice, 0.5); break; case FxType::Horn: play("buzzer", 0.85, nullptr, 1, Bus::Ice, 0.4); break; case FxType::Drop: play("puck", 0.35, at); break;
    case FxType::Save: if (e.team == 0) play(k > 0.7 ? "cheer" : "aah", 0.25 + 0.35 * k, nullptr, 1.05, Bus::Crowd, 0.1); else play("ooh", 0.3 + 0.5 * k, nullptr, 1, Bus::Crowd, 0.1); break;
    case FxType::Goal: if (e.team == 0) { play("horn", 0.8, nullptr, 1, Bus::Ice, 0.4); play("cheer", 1.5, nullptr, 1, Bus::Crowd, 0.1); play("confetti", 0.8); } else play("ooh", 0.7, nullptr, 0.92, Bus::Crowd, 0.1); break;
    default: break;
  }
}
void Sound::update(const Match* W, double dt, bool playing) {
  t += dt; if (!bed && clips.count("hum")) { bed = true; Mixer::Voice v; v.clip = &clips["hum"]; v.gain = 0; v.bus = Bus::Crowd; v.loop = true; v.id = kBed; v.send = 0; mixer.play(v); }
  double want = 0.5;
  if (W && playing) { const Puck& k = W->puck; want = W->phase == Phase::Play || W->phase == Phase::Shot ? 0.32 + 0.55 * sat((std::fabs(k.x) - 9) / 15) * (k.owner || hyp(k.vx, k.vz) > 5 ? 1 : 0.7) : 0.42; }
  hum = damp(hum, want, 1.4, dt); mixer.level(kBed, hum * 0.75);
  if (clapLeft > 0 && t >= clapAt) { play("clap", 0.5 * (clapLeft % 4 == 0 ? 1.2 : 1), nullptr, 0.95 + 0.1 * r.next(), Bus::Crowd, 0.2); clapLeft--; clapAt = t + clapGap; }
  if (!W || !playing) return;
  for (const Skater* p : W->skaters) {
    const int s = static_cast<int>(std::floor(p->phase * 2)); const rink::Spot at{ p->x, p->z }; const auto w = strides.find(p->key);
    if (w == strides.end()) strides[p->key] = s; else if (w->second != s) { w->second = s; if (p->drive > 0.25 && hyp(p->vx, p->vz) > 1.2) play("skate", 0.05 + 0.16 * p->drive, &at, 0.82 + 0.3 * r.next(), Bus::Ice, 0.08); }
    const bool st = std::fabs(p->stop) > 0.5; bool& was = stopping[p->key]; if (st && !was) play("stop", 0.34, &at, 0.9 + 0.2 * r.next(), Bus::Ice, 0.12); was = st;
  }
}

} // namespace fsh
