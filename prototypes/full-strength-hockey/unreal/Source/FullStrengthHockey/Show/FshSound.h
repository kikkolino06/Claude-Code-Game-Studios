// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// Everything you hear: a small mixer that turns recordings into two channels, and what to play when. The
// recordings are the ones the browser game makes (Content/Data/Sound); the organ plays from its notes.
#include "FshFigures.h"
#include <mutex>

namespace fsh {

/** One recording: 16 bits, one or two channels. */
struct Clip { int rate = 44100, channels = 1, frames = 0; std::vector<int16_t> data; };
/** Reads a .wav file. False when it is none, or of another kind. */
bool readWav(const std::vector<uint8_t>& file, Clip& out);

enum class Bus { Ice, Crowd, Music, Plain };

/** Mixes for the loudspeakers. render() may run on another thread than everything else. */
class Mixer {
public:
  explicit Mixer(int rate = 48000);
  void setRate(int rate);
  /** Stereo, left and right in turn, -1..1. */
  void render(float* out, int frames);
  struct Voice { const Clip* clip = nullptr; double gain = 1, pan = 0, pitch = 1, send = 0.25; Bus bus = Bus::Ice; bool loop = false; int id = 0; };
  void play(const Voice& v);
  /** The level of a looping voice, reached smoothly. */
  void level(int id, double gain);
  struct Note { double semitones, beats; bool rest; };
  void organ(const std::vector<Note>& notes, double bpm);
  /** Loudness of everything, and of each bus. */
  void volumes(double all, double ice, double crowd, double music);
  int voices() const;
private:
  struct Playing { Voice v; double at = 0, now = 0, aim = 0; bool done = false; };
  struct Tone { double from, len, hz; };
  void room(const float* in, float* outL, float* outR, int frames);
  mutable std::mutex lock; std::vector<Playing> list; std::vector<Tone> tones; double clock = 0; int rate = 48000;
  double all = 0, allNow = 0, bus[4] = { 1, 1, 0.5, 1 };
  struct Line { std::vector<float> d; size_t i = 0; float low = 0, feed = 0; }; std::vector<Line> comb[2], pass[2]; float wet = 1;
};

/** What to play when. */
class Sound {
public:
  explicit Sound(Mixer& m) : mixer(m), r(424242) {}
  /** Finds a recording by name ("slap", "hey0"); may be asked again and again. */
  std::map<std::string, Clip> clips;
  Speech speech;

  void volumes(bool silent);
  void play(const std::string& name, double v = 1, const rink::Spot* at = nullptr, double pitch = 1, Bus into = Bus::Ice, double send = 0.25);
  /** A player shouts; his face moves with the recording until it ends. */
  void shout(const Person* p, const std::string& word, double v = 0.5);
  /** The 52 numbers of a face that is shouting; false when it is quiet. */
  bool mouth(int key, float out[kFaceShapes]);
  void organ(int i);
  void claps(int n = 4, double gap = 0.42) { clapLeft = n; clapGap = gap; clapAt = t; }
  /** Something small happened on the ice. */
  void hear(const Fx& e);
  /** Every step: the room's level, and blades. */
  void update(const Match* W, double dt, bool playing);
  rink::Spot ear{ 0, 0 }; double flip = 1; // where the camera looks, and which way round
  bool muted = false; double hum = 0;
private:
  Mixer& mixer; Random r; double t = 0, tuneUntil = 0, clapGap = 0.42, clapAt = 0; int clapLeft = 0; bool bed = false;
  struct Saying { std::string id; double from, until; }; std::map<int, Saying> saying; std::map<int, int> strides; std::map<int, bool> stopping;
};

} // namespace fsh
