// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#include "FshBridge.h"
#include "Engine/Texture2D.h"
#include "ProceduralMeshComponent.h"
#include "TextureResource.h"
#include "UObject/Package.h"

DEFINE_LOG_CATEGORY(LogHockey);

namespace
{
	/** Red first in the game, blue first in the texture. */
	void Swap(const uint8* From, uint8* To, int32 Pixels)
	{
		for (int32 I = 0; I < Pixels; I++, From += 4, To += 4) { To[0] = From[2]; To[1] = From[1]; To[2] = From[0]; To[3] = From[3]; }
	}
	void AddMip(FTexturePlatformData& Data, int32 W, int32 H, int64 Bytes, TFunctionRef<void(uint8*)> Fill)
	{
		FTexture2DMipMap* Mip = new FTexture2DMipMap(W, H, 1);
		Data.Mips.Add(Mip);
		Mip->BulkData.Lock(LOCK_READ_WRITE);
		Fill(static_cast<uint8*>(Mip->BulkData.Realloc(Bytes)));
		Mip->BulkData.Unlock();
	}
	UTexture2D* Begin(int32 W, int32 H, EPixelFormat Format, bool bColour, bool bRepeat)
	{
		UTexture2D* Texture = NewObject<UTexture2D>(GetTransientPackage(), NAME_None, RF_Transient);
		FTexturePlatformData* Data = new FTexturePlatformData();
		Data->SizeX = W;
		Data->SizeY = H;
		Data->SetNumSlices(1);
		Data->PixelFormat = Format;
		Texture->SetPlatformData(Data);
		Texture->SRGB = bColour;
		Texture->NeverStream = true;
		Texture->LODGroup = TEXTUREGROUP_UI;            // never made coarser by the quality settings
		Texture->Filter = TF_Trilinear;
		Texture->AddressX = Texture->AddressY = bRepeat ? TA_Wrap : TA_Clamp;
		Texture->bNotOfflineProcessed = true;
		return Texture;
	}
	/** Hand rectangles of pixels over to the render thread, which frees them. */
	struct FParcel
	{
		TArray<FUpdateTextureRegion2D> Regions;
		TArray<uint8> Bytes;
	};
	void Send(UTexture2D* Texture, int32 Mip, FParcel* Parcel, int32 Pitch, int32 PixelBytes)
	{
		if (!Texture || !Texture->GetResource() || Parcel->Regions.IsEmpty()) { delete Parcel; return; }
		Texture->UpdateTextureRegions(Mip, Parcel->Regions.Num(), Parcel->Regions.GetData(), Pitch, PixelBytes, Parcel->Bytes.GetData(), [Parcel](uint8*, const FUpdateTextureRegion2D*) { delete Parcel; });
	}
}

UTexture2D* FshBridge::MakeTexture(const fsh::Image& Picture, bool bColour, bool bSmaller, bool bRepeat)
{
	if (Picture.empty()) return nullptr;
	UTexture2D* Texture = Begin(Picture.w, Picture.h, PF_B8G8R8A8, bColour, bRepeat);
	const auto Add = [&](const fsh::Image& M) { AddMip(*Texture->GetPlatformData(), M.w, M.h, int64(M.w) * M.h * 4, [&M](uint8* To) { Swap(M.px.data(), To, M.w * M.h); }); };
	Add(Picture);
	if (bSmaller)
	{
		fsh::Image Small;
		for (const fsh::Image* M = &Picture; M->w > 1 && M->h > 1 && M->w % 2 == 0 && M->h % 2 == 0;) { Small = fsh::halved(*M); M = &Small; Add(Small); }
	}
	Texture->UpdateResource();
	return Texture;
}

void FshBridge::Repaint(UTexture2D* Texture, const fsh::Image& Picture, int32 X, int32 Y, int32 W, int32 H)
{
	X = FMath::Clamp(X, 0, Picture.w);
	Y = FMath::Clamp(Y, 0, Picture.h);
	W = FMath::Min(W, Picture.w - X);
	H = FMath::Min(H, Picture.h - Y);
	if (!Texture || W <= 0 || H <= 0 || Texture->GetSizeX() != Picture.w || Texture->GetSizeY() != Picture.h) return;
	FParcel* Parcel = new FParcel;
	Parcel->Regions.Add(FUpdateTextureRegion2D(X, Y, 0, 0, W, H));
	Parcel->Bytes.SetNumUninitialized(W * H * 4);
	for (int32 Row = 0; Row < H; Row++) Swap(Picture.at(X, Y + Row), Parcel->Bytes.GetData() + Row * W * 4, W);
	Send(Texture, 0, Parcel, W * 4, 4);
}

UTexture2D* FshBridge::MakeMarks(const fsh::Marks& Marks)
{
	UTexture2D* Texture = Begin(Marks.width(), Marks.height(), PF_R8G8, false, false);
	for (int32 L = 0; L < fsh::Marks::kLevels; L++)
	{
		const std::vector<uint8_t>& From = Marks.pixels(L);
		const int64 Bytes = int64(Marks.width(L)) * Marks.height(L) * 2;
		AddMip(*Texture->GetPlatformData(), Marks.width(L), Marks.height(L), Bytes, [&](uint8* To) { FMemory::Memcpy(To, From.data(), FMath::Min<int64>(Bytes, From.size())); });
	}
	Texture->UpdateResource();
	return Texture;
}

void FshBridge::RepaintMarks(UTexture2D* Texture, const fsh::Marks& Marks, const std::vector<fsh::Marks::Square>& Squares)
{
	const int32 Pitch = fsh::Marks::kTile * 2;
	for (int32 L = 0; L < fsh::Marks::kLevels; L++)
	{
		FParcel* Parcel = new FParcel;
		int32 Rows = 0;
		for (const fsh::Marks::Square& Q : Squares)
		{
			if (Q.level != L || Q.w <= 0 || Q.h <= 0) continue;
			Parcel->Regions.Add(FUpdateTextureRegion2D(Q.x, Q.y, 0, Rows, Q.w, Q.h));
			Rows += Q.h;
		}
		Parcel->Bytes.SetNumUninitialized(Rows * Pitch);
		uint8* To = Parcel->Bytes.GetData();
		for (const FUpdateTextureRegion2D& R : Parcel->Regions)
			for (uint32 Row = 0; Row < R.Height; Row++, To += Pitch)
				FMemory::Memcpy(To, Marks.pixels(L).data() + ((R.DestY + Row) * size_t(Marks.width(L)) + R.DestX) * 2, R.Width * 2);
		Send(Texture, L, Parcel, Pitch, 2);
	}
}

void FshBridge::Put(UProceduralMeshComponent& Component, int32 Section, const fsh::Solid& Solid, UMaterialInterface* Material, const FVector& From)
{
	if (Solid.i.empty()) { Component.ClearMeshSection(Section); return; }
	const int32 N = static_cast<int32>(Solid.p.size());
	TArray<FVector> At, Normals;
	TArray<FVector2D> Uv, More[2];
	const TArray<FVector2D> None;
	TArray<FColor> Colours;
	TArray<int32> Triangles;
	At.Reserve(N); Normals.Reserve(N); Uv.Reserve(N); Colours.Reserve(N);
	for (const fsh::Point& P : Solid.p)
	{
		At.Add(FVector(P.x, P.z, P.y) * 100.0 - From);
		Normals.Add(FVector(P.nx, P.nz, P.ny));
		Uv.Add(FVector2D(P.u, P.v));
		Colours.Add(FColor(P.r, P.g, P.b, P.a));
	}
	for (const std::array<float, 4>& M : Solid.more) { More[0].Add(FVector2D(M[0], M[1])); More[1].Add(FVector2D(M[2], M[3])); }
	Triangles.Append(Solid.i.data(), static_cast<int32>(Solid.i.size()));
	Component.CreateMeshSection(Section, At, Triangles, Normals, Uv, More[0], More[1], None, Colours, TArray<FProcMeshTangent>(), false);
	if (Component.GetMaterial(Section) != Material) Component.SetMaterial(Section, Material);
}
