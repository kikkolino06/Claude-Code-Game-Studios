// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// Lets Unreal's loudspeakers play what the game's own mixer makes.
#include "Components/SynthComponent.h"
#include "FshSpeaker.generated.h"

namespace fsh { class Mixer; }

UCLASS(NotBlueprintable)
class UFshSpeaker : public USynthComponent
{
	GENERATED_BODY()

public:
	UFshSpeaker(const FObjectInitializer& ObjectInitializer);
	/** Whose sound to play; nothing: silence. */
	void Listen(fsh::Mixer* InMixer);

protected:
	virtual bool Init(int32& SampleRate) override;
	virtual int32 OnGenerateAudio(float* OutAudio, int32 NumSamples) override;

private:
	FCriticalSection Lock;                              // the loudspeakers ask from a thread of their own
	fsh::Mixer* Mixer = nullptr;
	int32 Rate = 48000;
};
