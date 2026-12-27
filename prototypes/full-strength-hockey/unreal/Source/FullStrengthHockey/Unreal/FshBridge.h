// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// From the game's world to Unreal's. The game: metres, x along the rink, y up, z across. Unreal: centimetres,
// X along the rink, Y across, Z up. And pictures: the game paints them, here they become textures.
#include "CoreMinimal.h"
#include "../Show/FshArt.h"
#include "../Show/FshRinkside.h"

class UTexture2D;
class UProceduralMeshComponent;
class UMaterialInterface;

DECLARE_LOG_CATEGORY_EXTERN(LogHockey, Log, All);

namespace FshBridge
{
	inline FVector Way(const fsh::Vec3& V) { return FVector(V.x, V.z, V.y); }
	inline FVector Place(const fsh::Vec3& V) { return FVector(V.x, V.z, V.y) * 100.0; }
	/** How a frame of the game is turned. */
	inline FQuat Turn(const fsh::Frame& F) { return FQuat(FMatrix(Way(F.x), Way(F.z), Way(F.y), FVector::ZeroVector)); }
	/** 0xRRGGBB as a colour for materials. */
	inline FLinearColor Tint(uint32 Rgb) { return FLinearColor(FColor(static_cast<uint8>(Rgb >> 16), static_cast<uint8>(Rgb >> 8), static_cast<uint8>(Rgb))); }

	/** A new texture. bColour: it holds colours, not numbers. bSmaller: with smaller copies for the distance. */
	UTexture2D* MakeTexture(const fsh::Image& Picture, bool bColour, bool bSmaller, bool bRepeat = false);
	/** Paint a part of the picture anew. X, Y, W, H in pixels. */
	void Repaint(UTexture2D* Texture, const fsh::Image& Picture, int32 X, int32 Y, int32 W, int32 H);
	/** The ice's marks: two numbers a pixel at six sizes; and the squares that changed. */
	UTexture2D* MakeMarks(const fsh::Marks& Marks);
	void RepaintMarks(UTexture2D* Texture, const fsh::Marks& Marks, const std::vector<fsh::Marks::Square>& Squares);

	/** Put triangles into a section of a component; nothing to draw clears it. */
	void Put(UProceduralMeshComponent& Component, int32 Section, const fsh::Solid& Solid, UMaterialInterface* Material, const FVector& From = FVector::ZeroVector);
}
