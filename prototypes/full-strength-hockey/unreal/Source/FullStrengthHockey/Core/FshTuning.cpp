// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#include "FshTuning.h"
#include "FshMath.h"
#include <cstring>

namespace fsh {

Tuning tune;

const TuningEntry kTuningList[] = {
#define FSH_ENTRY(name, value, least, most, step, about) { #name, &Tuning::name, value, least, most, step, about },
  FSH_TUNING(FSH_ENTRY)
#undef FSH_ENTRY
};
const int kTuningCount = static_cast<int>(sizeof(kTuningList) / sizeof(kTuningList[0]));

bool setTuning(const char* name, double value) {
  for (const TuningEntry& e : kTuningList) {
    if (std::strcmp(e.name, name) != 0) continue;
    tune.*(e.field) = clampd(value, e.least, e.most);
    return true;
  }
  return false;
}

} // namespace fsh
