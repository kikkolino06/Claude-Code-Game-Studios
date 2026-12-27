// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#include "FshSpeaker.h"
#include "../Show/FshSound.h"

UFshSpeaker::UFshSpeaker(const FObjectInitializer& ObjectInitializer) : Super(ObjectInitializer)
{
	NumChannels = 2;
	PreferredBufferLength = 512;
	bAllowSpatialization = false;                       // the mixer places things left and right itself
	bIsUISound = true;
	bAlwaysPlay = true;
}

void UFshSpeaker::Listen(fsh::Mixer* InMixer)
{
	FScopeLock Held(&Lock);
	Mixer = InMixer;
	if (Mixer) Mixer->setRate(Rate);
}

bool UFshSpeaker::Init(int32& SampleRate)
{
	NumChannels = 2;
	FScopeLock Held(&Lock);
	Rate = SampleRate;
	if (Mixer) Mixer->setRate(Rate);
	return true;
}

int32 UFshSpeaker::OnGenerateAudio(float* OutAudio, int32 NumSamples)
{
	FScopeLock Held(&Lock);
	if (Mixer) Mixer->render(OutAudio, NumSamples / 2);
	else FMemory::Memzero(OutAudio, sizeof(float) * NumSamples);
	return NumSamples;
}
