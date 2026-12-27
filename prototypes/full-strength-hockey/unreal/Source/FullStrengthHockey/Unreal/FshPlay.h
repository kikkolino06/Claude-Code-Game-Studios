// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// Unreal's three game classes: the mode that opens the building, the person at the controls, and what is drawn flat
// over the picture. The rules of the game are not here; they are in Core.
#include "CoreMinimal.h"
#include "UObject/SoftObjectPath.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/HUD.h"
#include "GameFramework/PlayerController.h"
#include "FshPlay.generated.h"

class AFshStage;
class FFshPads;

/** Passes keys, mouse and gamepads on to the game, then lets it go one frame further. */
UCLASS(NotBlueprintable)
class AFshController : public APlayerController
{
	GENERATED_BODY()

public:
	AFshController();
	virtual void BeginPlay() override;
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;
	virtual void PlayerTick(float DeltaTime) override;

	UPROPERTY() TObjectPtr<AFshStage> Stage;

private:
	void Listen();
	TSharedPtr<FFshPads> Pads;
	FVector2D MouseWas = FVector2D(-1, -1);
};

UCLASS(NotBlueprintable)
class AFshHud : public AHUD
{
	GENERATED_BODY()

public:
	virtual void DrawHUD() override;
};

UCLASS(NotBlueprintable)
class AFshMode : public AGameModeBase
{
	GENERATED_BODY()

public:
	AFshMode();
};
