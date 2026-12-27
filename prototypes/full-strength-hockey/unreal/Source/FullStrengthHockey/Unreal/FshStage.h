// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// The building and everybody in it. The game (fsh::Show) says each frame what there is to see; this puts it there.
#include "CoreMinimal.h"
#include "UObject/SoftObjectPath.h"
#include "GameFramework/Actor.h"
#include "Templates/PimplPtr.h"
#include "FshStage.generated.h"

class UCameraComponent;
class UCanvas;
class UFshSpeaker;
namespace fsh { class Show; }

UCLASS(NotBlueprintable)
class AFshStage : public AActor
{
	GENERATED_BODY()

public:
	AFshStage();
	virtual void BeginPlay() override;
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;
	virtual void CalcCamera(float DeltaTime, struct FMinimalViewInfo& OutResult) override;

	/** One frame: the game goes on by so many seconds, and everything is put where it now is. Size: the window in pixels. */
	void Frame(double Seconds, const FVector2D& Size);
	/** Menus, scores and words, flat over the picture. */
	void Paint(UCanvas& Canvas) const;
	/** The game itself, to hand it keys and clicks; nothing when its files are missing. */
	fsh::Show* Game() const;
	/** The picture jumped to another place this frame. */
	bool Cut() const { return bCut; }
	/** Why there is no game, if there is none. */
	const FString& Trouble() const { return Problem; }

private:
	struct FParts;
	UPROPERTY() TObjectPtr<UCameraComponent> Camera;
	UPROPERTY() TObjectPtr<UFshSpeaker> Speaker;
	UPROPERTY() TArray<TObjectPtr<UObject>> Kept;       // textures and materials made here, so that they are not cleared away
	TPimplPtr<FParts> Parts;
	FString Problem;
	bool bCut = true;
	double Near = 0.1;                                  // metres: nothing closer to the camera is drawn
};
