// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#include "FshBody.h"
#include "Animation/MorphTarget.h"
#include "Engine/SkeletalMesh.h"
#include "FshBridge.h"
#include "ReferenceSkeleton.h"
#include <sstream>

namespace
{
	struct FRest { fsh::Vec3 O; fsh::Frame F; bool bKnown = false; };
	FRest Rest[fsh::kBones];
}

UFshBody::UFshBody(const FObjectInitializer& ObjectInitializer) : Super(ObjectInitializer)
{
	PrimaryComponentTick.bCanEverTick = false;          // Pose() sends everything itself, in step with the stick and the camera
	PrimaryComponentTick.bStartWithTickEnabled = false;
	SetCollisionEnabled(ECollisionEnabled::NoCollision);
	SetGenerateOverlapEvents(false);
	BoundsScale = 2.5f;                                 // a dive reaches further than the standing model
	bCastDynamicShadow = true;
}

bool UFshBody::ReadRest(const std::string& Text)
{
	std::istringstream In(Text);
	std::string Line, Name;
	int32 Found = 0;
	while (std::getline(In, Line))
	{
		if (Line.empty() || Line[0] == '#') continue;
		std::istringstream Words(Line);
		double V[12];
		Words >> Name;
		for (double& Q : V) Words >> Q;
		for (int32 B = 0; B < fsh::kBones; B++)
			if (Name == fsh::kBoneNames[B] && Words)
			{
				Rest[B].O = { V[0], V[1], V[2] };
				Rest[B].F.x = { V[3], V[4], V[5] };
				Rest[B].F.y = { V[6], V[7], V[8] };
				Rest[B].F.z = { V[9], V[10], V[11] };
				Rest[B].bKnown = true;
				Found++;
			}
	}
	return Found == fsh::kBones;
}

void UFshBody::Dress(USkeletalMesh* InMesh)
{
	SetSkinnedAssetAndUpdate(InMesh);
	Fit();
}

void UFshBody::Fit()
{
	BoneOf.Reset(); RefLocal.Reset(); RefWhole.Reset(); Shapes.Reset();
	const USkeletalMesh* Model = Cast<USkeletalMesh>(GetSkinnedAsset());
	if (!Model) return;
	const FReferenceSkeleton& Bones = Model->GetRefSkeleton();
	RefLocal = Bones.GetRefBonePose();
	double Worst = 0;
	for (int32 I = 0; I < Bones.GetNum(); I++)
	{
		const int32 Parent = Bones.GetParentIndex(I);
		RefWhole.Add(Parent == INDEX_NONE ? RefLocal[I] : RefLocal[I] * RefWhole[Parent]);
		int32 Mine = INDEX_NONE;
		for (int32 B = 0; B < fsh::kBones; B++)
			if (Rest[B].bKnown && Bones.GetBoneName(I) == FName(UTF8_TO_TCHAR(fsh::kBoneNames[B]))) Mine = B;
		BoneOf.Add(Mine);
		if (Mine != INDEX_NONE) Worst = FMath::Max(Worst, FVector::Dist(RefWhole[I].GetLocation(), FshBridge::Place(Rest[Mine].O)));
	}
	Whole.SetNum(BoneOf.Num());
	if (Worst > 2.0) UE_LOG(LogHockey, Warning, TEXT("%s stands %.1f cm away from where the game expects it: was it imported with other settings?"), *Model->GetName(), Worst);
	for (int32 S = 0; S < fsh::kFaceShapes; S++) Shapes.Add(Model->FindMorphTarget(FName(UTF8_TO_TCHAR(fsh::kFaceNames[S]))));
}

void UFshBody::Face(const float* Weights)
{
	ActiveMorphTargets.Reset();
	MorphTargetWeights.SetNumZeroed(Shapes.Num());
	for (int32 S = 0; S < Shapes.Num(); S++)
	{
		MorphTargetWeights[S] = Weights[S];
		if (Shapes[S] && Weights[S] > 0.004f) ActiveMorphTargets.Add(Shapes[S].Get(), S);
	}
}

void UFshBody::Pose(const fsh::Figure& Figure, bool bNoHead)
{
	if (BoneOf.IsEmpty() || BoneSpaceTransforms.Num() != BoneOf.Num()) return;
	const FReferenceSkeleton& Bones = GetSkinnedAsset()->GetRefSkeleton();
	const fsh::Vec3 Feet{ Figure.x, 0, Figure.z };
	SetWorldTransform(FTransform(FQuat::Identity, FshBridge::Place(Feet), FVector(Figure.size)));
	for (int32 I = 0; I < BoneOf.Num(); I++)
	{
		const int32 Parent = Bones.GetParentIndex(I), B = BoneOf[I];
		if (B == INDEX_NONE)
		{
			Whole[I] = Parent == INDEX_NONE ? RefLocal[I] : RefLocal[I] * Whole[Parent];
		}
		else
		{
			// how the skin moves with this bone: from where the model stands to where he is now
			const FQuat Q = (FshBridge::Turn(Figure.bones.f[B]) * FshBridge::Turn(Rest[B].F).Inverse()).GetNormalized();
			const FVector To = FshBridge::Place(Figure.bones.o[B] - Feet) - Q.RotateVector(FshBridge::Place(Rest[B].O));
			Whole[I] = RefWhole[I] * FTransform(Q, To);
			if (bNoHead && B == fsh::kHead) Whole[I].SetScale3D(FVector(0.001));
		}
		BoneSpaceTransforms[I] = Parent == INDEX_NONE ? Whole[I] : Whole[I].GetRelativeTransform(Whole[Parent]);
		BoneSpaceTransforms[I].NormalizeRotation();
	}
	RefreshBoneTransforms();
}
