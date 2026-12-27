// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// A person, or a person's head, put bone by bone into the pose the game worked out.
#include "Components/PoseableMeshComponent.h"
#include "../Show/FshFigures.h"
#include "FshBody.generated.h"

class UMorphTarget;

UCLASS(NotBlueprintable)
class UFshBody : public UPoseableMeshComponent
{
	GENERATED_BODY()

public:
	UFshBody(const FObjectInitializer& ObjectInitializer);

	/** How the models stand when nobody has moved them (Content/Data/rest.txt). Read once, before any body is made. */
	static bool ReadRest(const std::string& Text);

	void Dress(USkeletalMesh* InMesh);
	/** Put him where the figure is, at the figure's size. bNoHead: the camera is inside it. */
	void Pose(const fsh::Figure& Figure, bool bNoHead);
	/** The 52 face shapes, 0..1. Call it before Pose. */
	void Face(const float* Weights);

private:
	void Fit();
	TArray<int32> BoneOf;                               // for each bone of the mesh the game's bone, or none
	TArray<FTransform> RefLocal, RefWhole, Whole;
	UPROPERTY() TArray<TObjectPtr<UMorphTarget>> Shapes;
};
