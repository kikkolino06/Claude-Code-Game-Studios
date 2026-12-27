// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#include "FshStage.h"
#include "../Show/FshShow.h"
#include "Camera/CameraComponent.h"
#include "CanvasItem.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/SpotLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/StaticMesh.h"
#include "Engine/Texture2D.h"
#include "Engine/TextureCube.h"
#include "FshBody.h"
#include "FshBridge.h"
#include "FshSpeaker.h"
#include "GameFramework/GameUserSettings.h"
#include "HAL/FileManager.h"
#include "HAL/PlatformProcess.h"
#include "ImageCore.h"
#include "ImageUtils.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "ProceduralMeshComponent.h"
#include "TextureResource.h"
#include <algorithm>
#include <sstream>

using namespace FshBridge;

namespace
{
	const TCHAR* const Home = TEXT("/Game/FullStrength/");
	/** White ice under the lamps is about this bright, in nits; it is what "white" means in this building. */
	constexpr float kWhite = 420.f;
	/** The town of the opening stands this high over the rink, clear of its mist; M_City knows the number too. */
	constexpr double kTown = 300000.0;
	constexpr int32 kLevels = 4;
	const char* const kLevelNames[kLevels] = { "Low", "Medium", "High", "Ultra" };
	const int32 kShadows[kLevels] = { 2, 4, 8, 18 };     // how many of the 18 banks of lamps throw shadows

	FString SaveFile(const std::string& Name) { return FPaths::ProjectSavedDir() / TEXT("FullStrength") / FString(UTF8_TO_TCHAR(Name.c_str())) + TEXT(".txt"); }
}

/** Everything that stands in the building, and how the game's people are dressed. */
struct AFshStage::FParts
{
	explicit FParts(AFshStage& InStage) : Stage(InStage) {}

	struct FPerson
	{
		UFshBody* Body = nullptr;
		UFshBody* Head = nullptr;
		UStaticMeshComponent* Stick = nullptr;
		const fsh::Person* Who = nullptr;
		UMaterialInstanceDynamic* Gear = nullptr;
		UTexture2D *Colours = nullptr, *Mask = nullptr;  // a goalie's own pictures
		TArray<UObject*> Clothes;                       // the materials made for him
		bool bSeen = false, bWasSeen = true;
		void Show(bool bOn)
		{
			if (bOn == bWasSeen) return;
			bWasSeen = bOn;
			Body->SetVisibility(bOn);
			if (Head) Head->SetVisibility(bOn);
			if (Stick) Stick->SetVisibility(bOn);
		}
	};
	struct FTeam { UTexture2D *Numbers = nullptr, *Jersey[2] = {}, *Gear = nullptr, *Stick = nullptr; };
	struct FNet { USceneComponent* Root = nullptr; UProceduralMeshComponent* Shape = nullptr; UProceduralMeshComponent* Bottle = nullptr; bool bStill = false; };

	AFshStage& Stage;
	fsh::Show Game;
	TArray<TFunction<void()>> Jobs;                     // pictures still to paint before the next match can be seen
	int32 JobsAtStart = 0, Dressed = 0, Level = -1;
	std::string LevelAsked;
	int32 IceOf = -1;
	fsh::Image IcePaint, IceArt;
	TMap<int32, FPerson> People, Coming;                // Coming: still being dressed, while the others stay in the picture
	UProceduralMeshComponent* Paper = nullptr;              // the studio's backdrop
	bool bPlain = false;
	int32 Painted = 0, Geared = 0;
	UProceduralMeshComponent *Town = nullptr, *Door = nullptr; // only while the opening runs: the town, and the gate the players come out of
	UPointLightComponent* DoorLight = nullptr;
	TArray<UObject*> Outside;                           // their materials and pictures
	int32 Built = 0;                                    // which opening they belong to
	FTeam Teams[2];
	UTexture2D *BannerArt[fsh::kBanners] = {}, *Atlas = nullptr, *Marks = nullptr, *Board = nullptr, *Ribbon = nullptr, *Ice = nullptr;
	UTexture2D *NumberMap[2] = {}, *HatMap = nullptr, *Decks = nullptr;
	UMaterialInstanceDynamic *IceSkin = nullptr, *BoardSkin = nullptr, *RibbonSkin = nullptr, *ChairSkin = nullptr, *CapSkin = nullptr, *Banners[fsh::kBanners] = {}, *CrowdSkin = nullptr, *GoalLight[2] = {};
	UMaterialInterface *RedPipe = nullptr, *WhitePipe = nullptr, *Cord = nullptr, *Flat = nullptr, *Air = nullptr, *BottleSkin = nullptr, *BottleCap = nullptr;
	UStaticMeshComponent* Puck = nullptr;
	UProceduralMeshComponent *FlatShape = nullptr, *AirShape = nullptr;
	FNet Nets[2];
	TArray<USpotLightComponent*> Lamps;
	USpotLightComponent* Party[4] = {};
	UPointLightComponent* GoalGlow[2] = {};
	UInstancedStaticMeshComponent* Crowd = nullptr;
	std::vector<float> Seats;                           // x, y, z, facing, who, and three numbers of his own
	FVector WasAt = FVector::ZeroVector, WasWay = FVector::ForwardVector;
	double Clock = 0;

	// ---- finding and making things -----------------------------------------------------------------------------

	template <class T> T* Find(const FString& Name) const
	{
		const FString Path = Home + Name + TEXT(".") + FPaths::GetBaseFilename(Name);
		T* Found = LoadObject<T>(nullptr, *Path);
		if (!Found) UE_LOG(LogHockey, Warning, TEXT("%s is missing."), *Path);
		return Found;
	}
	void Leave(FPerson& P)
	{
		P.Body->DestroyComponent();
		if (P.Head) P.Head->DestroyComponent();
		if (P.Stick) P.Stick->DestroyComponent();
		for (UObject* C : P.Clothes) Stage.Kept.Remove(C);
		if (P.Colours) Stage.Kept.Remove(P.Colours);
		if (P.Mask) Stage.Kept.Remove(P.Mask);
	}
	template <class T> T* Keep(T* Thing) { if (Thing) Stage.Kept.Add(Thing); return Thing; }
	UTexture2D* Texture(const TCHAR* Name) const { return Find<UTexture2D>(FString(TEXT("Textures/")) + Name); }
	UMaterialInstanceDynamic* Skin(const TCHAR* Name)
	{
		UMaterialInterface* Parent = Find<UMaterialInterface>(FString(TEXT("Materials/")) + Name);
		return Keep(UMaterialInstanceDynamic::Create(Parent, &Stage));
	}
	UMaterialInstanceDynamic* Plain(uint32 Rgb, float Rough, float Metal = 0.f)
	{
		UMaterialInstanceDynamic* M = Skin(TEXT("M_Surface"));
		M->SetVectorParameterValue(TEXT("Color"), Tint(Rgb));
		M->SetScalarParameterValue(TEXT("Rough"), Rough);
		M->SetScalarParameterValue(TEXT("Metal"), Metal);
		return M;
	}
	template <class T> T* Part(USceneComponent* On = nullptr)
	{
		T* C = NewObject<T>(&Stage);
		C->SetMobility(EComponentMobility::Movable);
		C->SetupAttachment(On ? On : Stage.GetRootComponent());
		return C;
	}
	UStaticMeshComponent* Model(const FString& Name, USceneComponent* On = nullptr)
	{
		UStaticMeshComponent* C = Part<UStaticMeshComponent>(On);
		C->SetStaticMesh(Name.StartsWith(TEXT("/")) ? LoadObject<UStaticMesh>(nullptr, *Name) : Find<UStaticMesh>(Name));
		C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		C->SetGenerateOverlapEvents(false);
		C->RegisterComponent();
		return C;
	}
	UProceduralMeshComponent* Shape(USceneComponent* On, bool bShadow)
	{
		UProceduralMeshComponent* C = Part<UProceduralMeshComponent>(On);
		C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		C->SetCastShadow(bShadow);
		C->RegisterComponent();
		return C;
	}
	fsh::Match& Match() const { return *Game.match(); }

	// ---- the building ----------------------------------------------------------------------------------------------

	bool Open()
	{
		const FString Folder = FPaths::ProjectContentDir() / TEXT("Data");
		fsh::supplies.read = [Folder](const std::string& Name, std::string& Bytes)
		{
			const FString File = FString(UTF8_TO_TCHAR(Name.c_str()));
			TArray<uint8> Data;
			if (!FFileHelper::LoadFileToArray(Data, *(Folder / File), FILEREAD_Silent) && !FFileHelper::LoadFileToArray(Data, *(Folder / TEXT("Sound") / File), FILEREAD_Silent)) return false;
			Bytes.assign(reinterpret_cast<const char*>(Data.GetData()), static_cast<size_t>(Data.Num()));
			return true;
		};
		Game.fetch = [](const std::string& Name) { FString Text; FFileHelper::LoadFileToString(Text, *SaveFile(Name), FFileHelper::EHashOptions::None, FILEREAD_Silent); return std::string(TCHAR_TO_UTF8(*Text)); };
		Game.keep = [](const std::string& Name, const std::string& Text) { FFileHelper::SaveStringToFile(FString(UTF8_TO_TCHAR(Text.c_str())), *SaveFile(Name), FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM); };
		// a person's own pictures for logos: whatever lies in the game's Logos folder
		const FString Logos = FPaths::ConvertRelativePathToFull(FPaths::ProjectSavedDir() / TEXT("FullStrength") / TEXT("Logos"));
		Game.pictures = [Logos]
		{
			TArray<FString> Names;
			IFileManager::Get().MakeDirectory(*Logos, true);
			for (const TCHAR* Kind : { TEXT("*.png"), TEXT("*.jpg"), TEXT("*.jpeg"), TEXT("*.bmp"), TEXT("*.tga") }) IFileManager::Get().FindFiles(Names, *(Logos / Kind), true, false);
			Names.Sort();
			std::vector<std::string> Out;
			for (const FString& N : Names) Out.push_back(TCHAR_TO_UTF8(*N));
			return Out;
		};
		Game.open = [Logos](const std::string& Name, fsh::Image& Out)
		{
			FImage Loaded, Bytes;
			if (!FImageUtils::LoadImage(*(Logos / FString(UTF8_TO_TCHAR(Name.c_str()))), Loaded) || Loaded.SizeX < 1 || Loaded.SizeY < 1 || Loaded.SizeX > 8192 || Loaded.SizeY > 8192) return false;
			Loaded.CopyTo(Bytes, ERawImageFormat::BGRA8, EGammaSpace::sRGB);
			const TArrayView64<FColor> From = Bytes.AsBGRA8();
			Out = fsh::Image(static_cast<int>(Bytes.SizeX), static_cast<int>(Bytes.SizeY));
			for (int64 I = 0; I < From.Num(); I++) { uint8* To = &Out.px[static_cast<size_t>(I) * 4]; To[0] = From[I].R; To[1] = From[I].G; To[2] = From[I].B; To[3] = From[I].A; }
			return true;
		};
		Game.browse = [Logos] { IFileManager::Get().MakeDirectory(*Logos, true); FPlatformProcess::ExploreFolder(*Logos); };
		if (!Game.start()) { Stage.Problem = UTF8_TO_TCHAR(Game.trouble.c_str()); return false; }
		std::string Rest;
		if (!fsh::supplies.read("rest.txt", Rest) || !UFshBody::ReadRest(Rest)) { Stage.Problem = TEXT("Content/Data/rest.txt is missing or damaged."); return false; }
		if (!Find<UStaticMesh>(TEXT("Arena/SM_Hall")) || !Find<USkeletalMesh>(TEXT("Characters/SK_Skater")) || !Find<UMaterialInterface>(TEXT("Materials/M_Surface")))
		{
			Stage.Problem = TEXT("The players and the rink are not in the project yet. Open the project in the Unreal editor once and let it bring them in.");
			return false;
		}
		Building();
		Lights();
		Things();
		House();
		return true;
	}

	/** What a material of the building or of a head looks like: Content/Data/looks.txt and heads.txt. */
	struct FLook { FLinearColor Color; float Rough = 0.5f, Metal = 0, Opacity = 1; bool bGlow = false; FString Map; };
	TMap<FName, FLook> Looks;
	TMap<FName, UMaterialInstanceDynamic*> Skins;
	void ReadLooks(const char* File)
	{
		std::string Text, Line, Name, Picture;
		fsh::supplies.read(File, Text);
		std::istringstream In(Text);
		while (std::getline(In, Line))
		{
			if (Line.empty() || Line[0] == '#') continue;
			std::istringstream Words(Line);
			FLook L;
			L.Color.A = 1;
			if (Words >> Name >> L.Color.R >> L.Color.G >> L.Color.B >> L.Rough >> L.Metal >> L.Opacity >> L.bGlow >> Picture)
			{
				if (Picture != "-") L.Map = UTF8_TO_TCHAR(Picture.c_str());
				Looks.Add(FName(UTF8_TO_TCHAR(Name.c_str())), L);
			}
		}
	}
	/** Give every slot of a model the material its name stands for. */
	void Dress(UMeshComponent& Mesh)
	{
		for (const FName Slot : Mesh.GetMaterialSlotNames())
		{
			UMaterialInstanceDynamic*& M = Skins.FindOrAdd(Slot);
			const FLook* L = Looks.Find(Slot);
			if (!M && L)
			{
				M = Skin(L->bGlow ? TEXT("M_Glow") : L->Opacity < 1 ? TEXT("M_Glass") : Slot.ToString().StartsWith(TEXT("M_Face")) ? TEXT("M_Skin") : Slot.ToString().StartsWith(TEXT("M_Eye")) ? TEXT("M_Eye") : TEXT("M_Surface"));
				M->SetVectorParameterValue(TEXT("Color"), L->Color);
				M->SetScalarParameterValue(TEXT("Rough"), L->Rough);
				M->SetScalarParameterValue(TEXT("Metal"), L->Metal);
				M->SetScalarParameterValue(TEXT("Opacity"), L->Opacity);
				M->SetScalarParameterValue(TEXT("Nits"), kWhite);
				if (!L->Map.IsEmpty()) M->SetTextureParameterValue(TEXT("Map"), Texture(*L->Map));
			}
			if (M) Mesh.SetMaterialByName(Slot, M);
		}
	}

	void Building()
	{
		ReadLooks("looks.txt");
		ReadLooks("heads.txt");
		ChairSkin = Plain(0x14161a, 0.55f);
		CapSkin = Plain(0x17375e, 0.34f);
		BoardSkin = Skin(TEXT("M_Glow"));
		RibbonSkin = Skin(TEXT("M_Glow"));
		BoardSkin->SetScalarParameterValue(TEXT("Nits"), kWhite * 1.5f);
		RibbonSkin->SetScalarParameterValue(TEXT("Nits"), kWhite * 1.15f);
		RibbonSkin->SetScalarParameterValue(TEXT("Scroll"), 0.012f);
		Skins.Add(TEXT("M_Chairs"), ChairSkin);
		Skins.Add(TEXT("M_Cap"), CapSkin);
		Skins.Add(TEXT("M_Board"), BoardSkin);
		Skins.Add(TEXT("M_Ribbon"), RibbonSkin);
		UMaterialInstanceDynamic* Netting = Skin(TEXT("M_Cords"));  // over the glass behind the goals
		Netting->SetVectorParameterValue(TEXT("Color"), Tint(0x05070a));
		Skins.Add(TEXT("M_Netting"), Netting);
		for (int32 I = 0; I < fsh::kBanners; I++) Skins.Add(*FString::Printf(TEXT("M_Banner_%d"), I), Banners[I] = Plain(0xffffff, 0.9f));
		Dress(*Model(TEXT("Arena/SM_Hall")));
		Dress(*Model(TEXT("Arena/SM_Seats")));
		UStaticMeshComponent* Glass = Model(TEXT("Arena/SM_Glass"));
		Glass->SetCastShadow(false);
		Dress(*Glass);
		IceSkin = Skin(TEXT("M_Ice"));
		Marks = Keep(MakeMarks(Game.marks));
		Game.marks.changed();
		IceSkin->SetTextureParameterValue(TEXT("Marks"), Marks);
		IceSkin->SetVectorParameterValue(TEXT("Span"), FLinearColor(static_cast<float>(fsh::Marks::kX * 2), static_cast<float>(fsh::Marks::kZ * 2), 0.f));
		Model(TEXT("Arena/SM_Ice"))->SetMaterial(0, IceSkin);
	}

	void Lights()
	{
		// eighteen banks of lamps in two rows under the roof; together about 1700 lux on the ice, as for television
		for (int32 I = 0; I < 18; I++)
		{
			USpotLightComponent* L = Part<USpotLightComponent>();
			L->SetWorldLocationAndRotation(FVector((I / 2 - 4) * 650.0, I % 2 ? 850.0 : -850.0, 2108.0), FRotator(-90, 0, 0));
			L->SetIntensityUnits(ELightUnits::Candelas);
			L->SetIntensity(kLamp);
			L->SetInnerConeAngle(34.f);
			L->SetOuterConeAngle(63.f);
			L->SetAttenuationRadius(5200.f);
			L->SetSourceRadius(60.f);
			L->SetTemperature(5600.f);
			L->bUseTemperature = true;
			L->SetVolumetricScatteringIntensity(0.6f);
			L->RegisterComponent();
			Lamps.Add(L);
		}
		// four in the home club's colour, for goals
		for (int32 I = 0; I < 4; I++)
		{
			USpotLightComponent* L = Party[I] = Part<USpotLightComponent>();
			const FVector From((I % 2 ? 2400.0 : -2400.0), (I / 2 ? 1900.0 : -1900.0), 1900.0);
			L->SetWorldLocationAndRotation(From, (FVector(I % 2 ? 600.0 : -600.0, 0, 0) - From).Rotation());
			L->SetIntensityUnits(ELightUnits::Candelas);
			L->SetIntensity(0.f);
			L->SetInnerConeAngle(10.f);
			L->SetOuterConeAngle(26.f);
			L->SetAttenuationRadius(7000.f);
			L->SetCastShadows(false);
			L->SetVolumetricScatteringIntensity(3.f);
			L->RegisterComponent();
		}
		// what a real hall gives back from its roof and stands; Lumen makes its own, the low settings need this
		USkyLightComponent* Sky = Part<USkyLightComponent>();
		Sky->SourceType = SLS_SpecifiedCubemap;
		Sky->Cubemap = LoadObject<UTextureCube>(nullptr, TEXT("/Engine/EngineResources/GrayTextureCube.GrayTextureCube"));
		Sky->SetIntensity(120.f);
		Sky->SetCastShadows(true);
		Sky->RegisterComponent();
		UExponentialHeightFogComponent* Fog = Part<UExponentialHeightFogComponent>();
		Fog->SetFogDensity(0.004f);
		Fog->SetFogHeightFalloff(0.05f);
		Fog->SetVolumetricFog(true);
		Fog->SetVolumetricFogScatteringDistribution(0.55f);
		Fog->SetVolumetricFogExtinctionScale(0.5f);
		Fog->RegisterComponent();
	}

	void Things()
	{
		Puck = Model(TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
		Puck->SetMaterial(0, Plain(0x0c0c0d, 0.62f));
		Flat = Skin(TEXT("M_Fx"));
		Air = Flat;
		FlatShape = Shape(nullptr, false);
		FlatShape->SetTranslucentSortPriority(2);
		AirShape = Shape(nullptr, false);
		AirShape->SetTranslucentSortPriority(4);
		RedPipe = Plain(0xc01522, 0.34f);
		WhitePipe = Plain(0xe9ebec, 0.42f);
		BottleSkin = Plain(0xe4efe6, 0.35f);
		BottleCap = Plain(0x1c8a4a, 0.4f);
		Cord = Skin(TEXT("M_Cords"));
		for (int32 I = 0; I < 2; I++)
		{
			FNet& N = Nets[I];
			N.Root = Part<USceneComponent>();
			N.Root->RegisterComponent();
			N.Shape = Shape(N.Root, true);
			N.Bottle = Shape(N.Root, true);
			fsh::Solid Red, White, Body, Cap;
			Game.goals[I].frame(Red, White);
			Game.goals[I].bottle(Body, Cap);
			Put(*N.Shape, 0, Red, RedPipe);
			Put(*N.Shape, 1, White, WhitePipe);
			Put(*N.Bottle, 0, Body, BottleSkin);
			Put(*N.Bottle, 1, Cap, BottleCap);

			// the red lamp behind the glass
			const double Side = Game.goals[I].side, Up = fsh::rink::glass(30) + 0.14;
			UStaticMeshComponent* Lamp = Model(TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
			Lamp->SetWorldTransform(FTransform(FQuat::Identity, FVector(Side * (fsh::rink::HALF_L + 0.12), 0, Up) * 100.0, FVector(0.22, 0.22, 0.22)));
			Lamp->SetCastShadow(false);
			GoalLight[I] = Skin(TEXT("M_Glow"));
			GoalLight[I]->SetVectorParameterValue(TEXT("Color"), FLinearColor(1.f, 0.02f, 0.01f));
			Lamp->SetMaterial(0, GoalLight[I]);
			UPointLightComponent* G = GoalGlow[I] = Part<UPointLightComponent>();
			G->SetWorldLocation(FVector(Side * (fsh::rink::HALF_L - 0.3), 0, Up + 0.1) * 100.0);
			G->SetIntensityUnits(ELightUnits::Candelas);
			G->SetIntensity(0.f);
			G->SetLightColor(FLinearColor(1.f, 0.03f, 0.02f));
			G->SetAttenuationRadius(1600.f);
			G->SetCastShadows(false);
			G->RegisterComponent();
		}
		for (int32 G = 0; G < 2; G++) NumberMap[G] = Keep(MakeTexture(fsh::supplies.picture(G ? "goalie_number" : "skater_number"), false, true));
		HatMap = Keep(MakeTexture(fsh::supplies.picture("skater_hat"), false, true));
		// the skaters' sticks: five pictures side by side
		fsh::Image Row;
		for (int32 D = 0; D < fsh::kDecks; D++)
		{
			const fsh::Image One = fsh::stickPicture(D);
			if (Row.empty()) Row = fsh::Image(One.w * fsh::kDecks, One.h);
			for (int32 Y = 0; Y < One.h; Y++) std::copy_n(One.at(0, Y), One.w * 4, Row.at(D * One.w, Y));
		}
		Decks = Keep(MakeTexture(Row, true, false));
	}

	void House()
	{
		std::string Bytes;
		if (!fsh::supplies.read("crowd.bin", Bytes)) return;
		Seats.resize(Bytes.size() / sizeof(float));
		FMemory::Memcpy(Seats.data(), Bytes.data(), Seats.size() * sizeof(float));
		CrowdSkin = Skin(TEXT("M_Crowd"));
		Crowd = Part<UInstancedStaticMeshComponent>();
		Crowd->SetStaticMesh(Find<UStaticMesh>(TEXT("Arena/SM_Fan")));
		Crowd->SetMaterial(0, CrowdSkin);
		Crowd->SetNumCustomDataFloats(8);
		Crowd->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		Crowd->SetCastShadow(false);
		Crowd->bAffectDynamicIndirectLighting = false;
		Crowd->bAffectDistanceFieldLighting = false;
		Crowd->SetVisibleInRayTracing(false);
		Crowd->RegisterComponent();
		TArray<FTransform> Places;
		for (size_t I = 0; I + 7 < Seats.size(); I += 8) Places.Add(FTransform(Place({ Seats[I], Seats[I + 1], Seats[I + 2] })));
		Crowd->AddInstances(Places, false, true);
		for (int32 I = 0; I < Places.Num(); I++) for (int32 K = 0; K < 5; K++) Crowd->SetCustomDataValue(I, K, Seats[static_cast<size_t>(I) * 8 + 3 + K], false);
	}

	/** Shirts in the home club's colours, and a few of the visitors'. */
	void DressHouse(const fsh::Kit& H, const fsh::Kit& A)
	{
		if (!Crowd) return;
		const auto Mix = [](uint32 P, uint32 Q, float K) { return FMath::Lerp(Tint(P), Tint(Q), K); };
		const FLinearColor Pal[13] = { Tint(H.base), Tint(H.base), Tint(H.base), Mix(H.trim, H.base, 0.35f), Mix(H.line, 0x8d949c, 0.45f), Tint(A.trim), Tint(0x1b1d21), Tint(0x2c3036), Tint(0x555960), Tint(0x6b6357), Tint(0x22304a), Tint(0x4a2323), Tint(0xa9aaa6) };
		fsh::Random R(77);
		const int32 N = Crowd->GetInstanceCount();
		for (int32 I = 0; I < N; I++)
		{
			const double Q = R.next();
			const FLinearColor C = Pal[Q < 0.46 ? static_cast<int32>(R.next() * 5) : Q < 0.51 ? 5 : 6 + static_cast<int32>(R.next() * 7)] * static_cast<float>(R.range(0.7, 1.1));
			Crowd->SetCustomDataValue(I, 5, C.R, false);
			Crowd->SetCustomDataValue(I, 6, C.G, false);
			Crowd->SetCustomDataValue(I, 7, C.B, I == N - 1);
		}
	}

	// ---- clothes ------------------------------------------------------------------------------------------------------

	/** A new match: list all the pictures it needs. One or two are painted each frame while the screen says so. */
	void Prepare()
	{
		Dressed = Game.staged;
		Jobs.Reset();
		for (auto& [Key, P] : Coming) Leave(P);
		Coming.Reset();
		for (auto& [Key, P] : People) P.Who = nullptr;      // the match they were in is gone
		if (Game.fitting.on) { Fit(); return; }
		for (auto& [Key, P] : People) Leave(P);
		People.Reset();
		Clear();
		if (Game.city && Game.gate) Raise();
		const fsh::Club& Host = fsh::clubOf(Match(), 0);
		const std::string Name = Game.hall.name;
		Jobs.Add([this, &Host, Name]
		{
			DressHouse(Host.home, fsh::kitOf(Match(), 1));
			ChairSkin->SetVectorParameterValue(TEXT("Color"), FMath::Lerp(Tint(fsh::lum(Host.home.base) > 0.35 ? Host.home.trim : Host.home.base), Tint(0x0a0c10), 0.45f));
			CapSkin->SetVectorParameterValue(TEXT("Color"), Tint(fsh::lum(Host.home.base) < 0.06 ? fsh::mixRgb(Host.home.base, Host.home.trim, 0.55) : Host.home.base));
			for (int32 I = 0; I < fsh::kBanners; I++) { BannerArt[I] = Swap(BannerArt[I], MakeTexture(fsh::bannerPicture(Host, I), true, true)); Banners[I]->SetTextureParameterValue(TEXT("Map"), BannerArt[I]); }
			for (USpotLightComponent* L : Party) L->SetLightColor(Tint(Host.home.trim));
			IceArt = fsh::iceArt(Host, Name, 4096);
			if (IcePaint.empty()) IcePaint = fsh::Image(4096, 2048);
		});
		for (int32 Half = 0; Half < 4; Half++) Jobs.Add([this, Half] { fsh::parallelRows(512, [this, Half](int From, int To) { fsh::iceRows(IcePaint, IceArt, Half * 512 + From, Half * 512 + To, true); }); });
		Jobs.Add([this]
		{
			Ice = Swap(Ice, MakeTexture(IcePaint, true, true));
			IceSkin->SetTextureParameterValue(TEXT("Art"), Ice);
		});
		for (int32 T = 0; T < 2; T++)
		{
			DressTeam(T);
			for (const auto& P : Match().men[T]) Jobs.Add([this, Q = P.get()] { AddPerson(*Q, fsh::FigureKind::Skater); });
			for (const auto& P : Match().keepers[T]) Jobs.Add([this, Q = P.get()] { AddPerson(*Q, fsh::FigureKind::Goalie); });
		}
		for (const auto& P : Match().officials) Jobs.Add([this, Q = P.get()] { AddPerson(*Q, fsh::FigureKind::Official); });
		Jobs.Add([this] { Bring(); });
		JobsAtStart = Jobs.Num();
	}
	/** The opening's town and its gate, one piece at a time. */
	void Raise()
	{
		if (!Town)
		{
			Town = Shape(nullptr, false);
			Town->SetWorldLocation(FVector(0, 0, kTown));
			Door = Shape(nullptr, false);
			DoorLight = Part<UPointLightComponent>();
			DoorLight->SetWorldLocation(FVector(fsh::Gate::kX, fsh::Gate::kZ + 1.6, 2.6) * 100.0);
			DoorLight->SetIntensityUnits(ELightUnits::Candelas);
			DoorLight->SetAttenuationRadius(1100.f);
			DoorLight->SetSourceRadius(80.f);
			DoorLight->SetCastShadows(false);
			DoorLight->SetVolumetricScatteringIntensity(2.f);
			DoorLight->RegisterComponent();
			Town->SetVisibility(false);
			Door->SetVisibility(false);
			DoorLight->SetVisibility(false);
		}
		const auto Mine = [this](UMaterialInstanceDynamic* M) { Outside.Add(M); return M; };
		for (int32 I = 0; I < static_cast<int32>(Game.city->pieces.size()); I++) Jobs.Add([this, I, Mine]
		{
			if (!Game.city) return;
			const fsh::CityPiece& C = Game.city->pieces[static_cast<size_t>(I)];
			UMaterialInstanceDynamic* M = Mine(Skin(TEXT("M_City")));
			M->SetScalarParameterValue(TEXT("Part"), static_cast<float>(C.part));
			M->SetVectorParameterValue(TEXT("A"), Tint(Game.city->dark));
			M->SetVectorParameterValue(TEXT("B"), Tint(Game.city->bright));
			M->SetScalarParameterValue(TEXT("Nits"), kWhite * 0.84f);
			if (!C.map.empty())
			{
				UTexture2D* Map = Keep(MakeTexture(C.map, true, true, C.part == fsh::CityPart::Ribbon));
				Outside.Add(Map);
				M->SetTextureParameterValue(TEXT("Map"), Map);
			}
			Put(*Town, I, C.shape, M);
		});
		Jobs.Add([this, Mine]
		{
			if (!Game.gate) return;
			const fsh::Gate& G = *Game.gate;
			const auto Lit = [this, &Mine](const TCHAR* Name, const FLinearColor& Color, float Nits)
			{
				UMaterialInstanceDynamic* M = Mine(Skin(Name));
				M->SetVectorParameterValue(TEXT("Color"), Color);
				M->SetScalarParameterValue(TEXT("Nits"), Nits);
				return M;
			};
			Put(*Door, 0, G.frame, Mine(Plain(0x0b0c10, 0.55f, 0.4f)));
			Put(*Door, 1, G.lamps, Lit(TEXT("M_Glow"), Tint(G.colour), kWhite * 3.2f));
			Put(*Door, 2, G.cloth, Mine(Plain(0x050607, 1.f)));
			Put(*Door, 3, G.passage, Lit(TEXT("M_Passage"), Tint(G.colour), kWhite * 0.62f));
			UMaterialInstanceDynamic* Sign = Lit(TEXT("M_Glow"), FLinearColor::White, kWhite * 0.8f);
			UTexture2D* Name = Keep(MakeTexture(G.name, true, true));
			Outside.Add(Name);
			Sign->SetTextureParameterValue(TEXT("Map"), Name);
			Put(*Door, 4, G.sign, Sign);
			DoorLight->SetLightColor(Tint(G.colour));
		});
		Jobs.Add([this] { Built = Game.outside; });
	}
	/** The opening is over: give its memory back. */
	void Clear()
	{
		if (Town) { Town->ClearAllMeshSections(); Town->EmptyOverrideMaterials(); Town->SetVisibility(false); }
		if (Door) { Door->ClearAllMeshSections(); Door->EmptyOverrideMaterials(); Door->SetVisibility(false); DoorLight->SetVisibility(false); }
		for (UObject* O : Outside) Stage.Kept.Remove(O);
		Outside.Reset();
		Built = Game.outside;
	}
	/** The pictures a whole club shares. */
	void DressTeam(int32 T)
	{
		Jobs.Add([this, T] { Teams[T].Numbers = Swap(Teams[T].Numbers, MakeTexture(fsh::numbersPicture(Club(T)), false, true)); });
		for (int32 G = 0; G < 2; G++) Jobs.Add([this, T, G] { Teams[T].Jersey[G] = Swap(Teams[T].Jersey[G], MakeTexture(fsh::jerseyPicture(Club(T), Kit(T), G == 1), true, true)); });
		Jobs.Add([this, T]
		{
			Teams[T].Gear = Swap(Teams[T].Gear, MakeTexture(fsh::gearPicture(Kit(T), false), true, true));
			Teams[T].Stick = Swap(Teams[T].Stick, MakeTexture(fsh::goalieStickPicture(Kit(T)), true, true));
		});
	}
	/** Everybody is dressed: they take the places of those who were there. */
	void Bring()
	{
		for (auto& [Key, P] : People) Leave(P);
		People = MoveTemp(Coming);
		Coming.Reset();
	}
	/** In the mask studio only the ones who are looked at get dressed, and nobody waits for it. */
	void Fit()
	{
		const std::vector<int> Cast = Game.fitting.cast;
		if (Cast.empty()) return;
		const int32 T = Cast[0] / 100;
		DressTeam(T);
		for (const auto& P : Match().keepers[T]) if (std::find(Cast.begin(), Cast.end(), P->key) != Cast.end()) Jobs.Add([this, Q = P.get()] { AddPerson(*Q, fsh::FigureKind::Goalie); });
		for (const auto& P : Match().men[T]) if (std::find(Cast.begin(), Cast.end(), P->key) != Cast.end()) Jobs.Add([this, Q = P.get()] { AddPerson(*Q, fsh::FigureKind::Skater); });
		Jobs.Add([this] { Bring(); });
	}
	/** What he changed on his mask or pads since the last frame. */
	void Studio()
	{
		const fsh::Fitting& F = Game.fitting;
		if (F.on != bPlain)
		{
			bPlain = F.on;
			if (!Paper)
			{
				UMaterialInstanceDynamic* Grey = Skin(TEXT("M_Glow"));
				Grey->SetTextureParameterValue(TEXT("Map"), Keep(MakeTexture(fsh::paperPicture(), true, false)));
				Grey->SetScalarParameterValue(TEXT("Nits"), kWhite);
				fsh::Solid Wall;                            // grey paper, 60 by 16 metres
				const fsh::Vec3 Front{ 0, 0, 1 };
				Wall.quad(Wall.add({ -30, 0, -6.2 }, Front, 0, 1), Wall.add({ 30, 0, -6.2 }, Front, 1, 1), Wall.add({ 30, 16, -6.2 }, Front, 1, 0), Wall.add({ -30, 16, -6.2 }, Front, 0, 0));
				Paper = Shape(nullptr, false);
				Put(*Paper, 0, Wall, Grey);
			}
			Paper->SetVisibility(F.on);
			IceSkin->SetScalarParameterValue(TEXT("Plain"), F.on ? 1.f : 0.f);
		}
		if (!F.on) { Painted = Geared = 0; return; }
		if (FPerson* G = People.Find(F.goalie); G && G->Who)
		{
			if (Painted != F.paint && !F.art.empty()) { Painted = F.paint; PaintMask(*G, F.art); }
			if (Geared != F.gear) { Geared = F.gear; PaintGear(*G); }
		}
	}
	const fsh::Club& Club(int32 T) const { return fsh::clubOf(Match(), T); }
	const fsh::Kit& Kit(int32 T) const { return fsh::kitOf(Match(), T); }
	/** The new texture takes the old one's place, and the old one may go. */
	UTexture2D* Swap(UTexture2D* Old, UTexture2D* New) { if (Old) Stage.Kept.Remove(Old); return Keep(New); }

	/** Which goalie of his club somebody is, from his key. */
	int32 GoalieOf(const fsh::Person& P) const { return Club(P.team).G[1].number == P.info->number ? 1 : 0; }
	/** His pads, gloves and the wires of his mask. */
	void PaintGear(FPerson& Who)
	{
		const fsh::Person& P = *Who.Who;
		const int32 G = GoalieOf(P), C = Match().club[P.team];
		const fsh::GoalieGear Own = fsh::wardrobe.gearOf(C, G);
		Who.Colours = Swap(Who.Colours, MakeTexture(fsh::gearPicture(Kit(P.team), true, &Own, Own.design.empty() ? fsh::Wardrobe::bornDesign(C, G) : Own.design, fsh::wardrobe.maskOf(C, G).cage), true, true));
		Who.Gear->SetTextureParameterValue(TEXT("Color"), Who.Colours);
	}
	void PaintMask(FPerson& Who, const fsh::Image& Art)
	{
		const fsh::Person& P = *Who.Who;
		const fsh::Mask Mask = fsh::wardrobe.maskOf(Match().club[P.team], GoalieOf(P));
		Who.Mask = Swap(Who.Mask, MakeTexture(Art, true, true, true));
		Who.Gear->SetTextureParameterValue(TEXT("Mask"), Who.Mask);
		const fsh::Finish& Coat = fsh::finishOf(Mask.finish);
		Who.Gear->SetScalarParameterValue(TEXT("Masked"), 1.f);
		Who.Gear->SetVectorParameterValue(TEXT("Coat"), FLinearColor(static_cast<float>(Coat.rough), static_cast<float>(Coat.metal), static_cast<float>(Coat.flake)));
		UMaterialInterface* Nothing = Find<UMaterialInterface>(TEXT("Materials/M_Nothing"));
		Who.Body->SetMaterialByName(TEXT("M_Goalie_Bars"), Mask.wires == "bars" ? static_cast<UMaterialInterface*>(Who.Gear) : Nothing);
		Who.Body->SetMaterialByName(TEXT("M_Goalie_Eyes"), Mask.wires == "bars" ? Nothing : static_cast<UMaterialInterface*>(Who.Gear));
	}

	void AddPerson(const fsh::Person& P, fsh::FigureKind Kind)
	{
		if (!P.info || Coming.Contains(P.key)) return;
		const bool bGoalie = Kind == fsh::FigureKind::Goalie, bOfficial = Kind == fsh::FigureKind::Official;
		const FString K = bGoalie ? TEXT("Goalie") : bOfficial ? TEXT("Official") : TEXT("Skater");
		FPerson New;
		New.Body = Part<UFshBody>();
		New.Body->RegisterComponent();
		New.Body->Dress(Find<USkeletalMesh>(TEXT("Characters/SK_") + K));
		New.Head = Part<UFshBody>();
		New.Head->RegisterComponent();
		New.Head->Dress(Find<USkeletalMesh>(FString::Printf(TEXT("Heads/SK_Head_%02d"), FMath::Clamp(P.info->face, 0, 9))));
		Dress(*New.Body);                                   // the visor
		Dress(*New.Head);

		UMaterialInstanceDynamic *Shirt = Skin(TEXT("M_Jersey")), *Gear = Skin(TEXT("M_Gear"));
		New.Gear = Gear;
		New.Who = &P;
		New.Clothes = { Shirt, Gear };
		for (UMaterialInstanceDynamic* M : { Shirt, Gear })
		{
			const FString Which = TEXT("T_") + K + (M == Shirt ? TEXT("_Jersey_") : TEXT("_Gear_"));
			M->SetTextureParameterValue(TEXT("Normal"), Texture(*(Which + TEXT("N"))));
			M->SetTextureParameterValue(TEXT("ORM"), Texture(*(Which + TEXT("ORM"))));
		}
		if (bOfficial)
		{
			Shirt->SetTextureParameterValue(TEXT("Color"), Texture(TEXT("T_Official_Jersey")));
			Gear->SetTextureParameterValue(TEXT("Color"), Texture(TEXT("T_Official_Gear")));
		}
		else
		{
			const int32 T = P.team;
			const fsh::Kit& Colours = Kit(T);
			const std::vector<const fsh::PlayerInfo*> All = Club(T).all();
			int32 At = 0;
			for (size_t I = 0; I < All.size(); I++) if (All[I]->number == P.info->number) At = static_cast<int32>(I);
			const fsh::Cell C = fsh::numberCell(At);
			const FLinearColor Cell(static_cast<float>(C.x), static_cast<float>(C.y), static_cast<float>(C.w), static_cast<float>(C.h));
			Shirt->SetTextureParameterValue(TEXT("Color"), Teams[T].Jersey[bGoalie ? 1 : 0]);
			Shirt->SetTextureParameterValue(TEXT("NumberMap"), NumberMap[bGoalie ? 1 : 0]);
			Shirt->SetTextureParameterValue(TEXT("Numbers"), Teams[T].Numbers);
			Shirt->SetScalarParameterValue(TEXT("Numbered"), 1.f);
			Shirt->SetVectorParameterValue(TEXT("Cell"), Cell);
			Shirt->SetVectorParameterValue(TEXT("NumberColor"), Tint(Colours.number));
			Shirt->SetVectorParameterValue(TEXT("EdgeColor"), Tint(Colours.edge));
			New.Stick = Model(FString::Printf(TEXT("Characters/SM_Stick_%s_%s"), bGoalie ? TEXT("Goalie") : TEXT("Skater"), P.hand > 0 ? TEXT("L") : TEXT("R")));
			UMaterialInstanceDynamic* Wood = Skin(TEXT("M_Stick"));
			New.Clothes.Add(Wood);
			if (bGoalie)
			{
				PaintGear(New);
				if (Game.fitting.on && !Game.fitting.art.empty()) PaintMask(New, Game.fitting.art);
				else
				{
					// the one who starts gets the finer picture of his mask
					const int32 Wide = Match().goalies[T] == &P ? 2048 : 1024;
					fsh::Image Art(Wide, Wide / 2);
					const fsh::MaskJob Job = fsh::maskJob(fsh::wardrobe.maskOf(Match().club[T], GoalieOf(P)), Match().club[T]);
					fsh::parallelRows(Wide / 2, [&](int From, int To) { fsh::maskRows(Art, Job, From, To); });
					PaintMask(New, Art);
				}
				Wood->SetTextureParameterValue(TEXT("Color"), Teams[T].Stick);
			}
			else
			{
				Gear->SetTextureParameterValue(TEXT("Color"), Teams[T].Gear);
				Gear->SetTextureParameterValue(TEXT("HatMap"), HatMap);
				Gear->SetTextureParameterValue(TEXT("Numbers"), Teams[T].Numbers);
				Gear->SetScalarParameterValue(TEXT("Numbered"), 1.f);
				Gear->SetVectorParameterValue(TEXT("Cell"), Cell);
				Gear->SetVectorParameterValue(TEXT("NumberColor"), fsh::lum(Colours.helmet) > 0.5 ? Tint(0x14161a) : Tint(0xf4f5f5));
				const double Wave = FMath::Sin((P.info->number * 1.7 + T * 9.1) * 127.1 + 11.7) * 43758.5453;
				Wood->SetTextureParameterValue(TEXT("Color"), Decks);
				Wood->SetScalarParameterValue(TEXT("Decks"), static_cast<float>(fsh::kDecks));
				Wood->SetScalarParameterValue(TEXT("Deck"), static_cast<float>(FMath::FloorToInt32((Wave - FMath::FloorToDouble(Wave)) * fsh::kDecks)));
			}
			New.Stick->SetMaterial(0, Wood);
		}
		New.Body->SetMaterialByName(*(TEXT("M_") + K + TEXT("_Jersey")), Shirt);
		New.Body->SetMaterialByName(*(TEXT("M_") + K + TEXT("_Gear")), Gear);
		New.Show(false);
		Coming.Add(P.key, New);
	}

	// ---- every frame ----------------------------------------------------------------------------------------------------

	void Quality()
	{
		const std::string& Wish = Game.settings.text("quality");
		if (Wish == LevelAsked) return;
		LevelAsked = Wish;
		UGameUserSettings* Set = GEngine ? GEngine->GetGameUserSettings() : nullptr;
		if (!Set) return;
		if (Wish == "auto")
		{
			Set->RunHardwareBenchmark();
			Set->ApplyHardwareBenchmarkResults();
			Level = Set->GetOverallScalabilityLevel();
			if (Level < 0) Level = 2;
		}
		else
		{
			Level = Wish == "low" ? 0 : Wish == "medium" ? 1 : Wish == "high" ? 2 : 3;
			Set->SetOverallScalabilityLevel(Level);
			Set->ApplyNonResolutionSettings();
		}
		Level = FMath::Clamp(Level, 0, kLevels - 1);
		Game.level = kLevelNames[Level];
		for (int32 I = 0; I < Lamps.Num(); I++) Lamps[I]->SetCastShadows((I * 7) % Lamps.Num() < kShadows[Level]);     // the shadows come from all over the roof
	}

	void See(const fsh::Picture& P, double Aspect)
	{
		const FVector Up(0, 0, P.city ? kTown : 0), At = Place(P.cam.p) + Up, Look = Place(P.cam.at) + Up, Forward = (Look - At).GetSafeNormal();
		Stage.bCut = FVector::Dist(At, WasAt) > 150.0 || (Forward | WasWay) < 0.9;
		WasAt = At;
		WasWay = Forward;
		UCameraComponent& C = *Stage.Camera;
		C.SetWorldLocationAndRotation(At, FRotationMatrix::MakeFromXZ(Forward, Way(P.cam.up)).Rotator());
		C.SetFieldOfView(static_cast<float>(FMath::RadiansToDegrees(2.0 * FMath::Atan(FMath::Tan(FMath::DegreesToRadians(P.cam.fov) / 2) * Aspect))));
		Stage.Near = P.cam.zNear;
		FPostProcessSettings& S = C.PostProcessSettings;
		const bool bSoft = P.blur > 0 && P.focus > 0;
		S.DepthOfFieldFocalDistance = bSoft ? static_cast<float>(P.focus * 100) : 0.f;
		S.DepthOfFieldFstop = P.blur > 5 ? 1.8f : 2.8f;
		S.DepthOfFieldSqueezeFactor = 1.f + 0.6f * static_cast<float>(P.lens);
		S.SceneFringeIntensity = 0.6f * static_cast<float>(P.lens);
		S.LensFlareIntensity = 0.15f + 0.5f * static_cast<float>(P.lens);
	}

	void Players(const fsh::Picture& P)
	{
		for (auto& [Key, Q] : People) Q.bSeen = false;
		for (const fsh::Figure& F : P.men)
		{
			FPerson* Q = People.Find(F.key);
			if (!Q || Q->bSeen) continue;
			Q->bSeen = true;
			const bool bInside = P.hidden == F.key;
			Q->Show(true);
			Q->Body->Pose(F, bInside);
			float Shapes[fsh::kFaceShapes];
			Game.face(F, Shapes);
			Q->Head->Face(Shapes);
			Q->Head->Pose(F, bInside);
			if (Q->Stick)
			{
				Q->Stick->SetVisibility(F.hasStick);
				if (F.hasStick) Q->Stick->SetWorldTransform(FTransform(Turn(F.stick.f), Place(F.stick.o))); // his size is in the place already; every stick is as long
			}
		}
		for (auto& [Key, Q] : People) if (!Q.bSeen) Q.Show(false);
	}

	void Rest(const fsh::Picture& P, double Seconds)
	{
		Puck->SetVisibility(P.puck.seen);
		if (P.puck.seen) Puck->SetWorldTransform(FTransform(Turn(fsh::mul(fsh::rotY(P.puck.ang), fsh::rotX(P.puck.tilt))), Place(P.puck.o), FVector(fsh::rink::PUCK_R * 2, fsh::rink::PUCK_R * 2, fsh::rink::PUCK_H * 2)));
		for (int32 I = 0; I < 2; I++)
		{
			fsh::GoalNet& G = Game.goals[I];
			FNet& N = Nets[I];
			N.Root->SetWorldLocationAndRotation(FVector(G.side * fsh::rink::GOAL + P.nets[I].x, P.nets[I].z, 0) * 100.0, FQuat(FVector::UpVector, -P.nets[I].a));
			if (G.moving() || !N.bStill)
			{
				N.bStill = !G.moving();
				fsh::Solid Cords;
				G.cords(Cords);
				Put(*N.Shape, 2, Cords, Cord);
			}
			const fsh::Placed B = G.bottlePlace();
			N.Bottle->SetRelativeLocationAndRotation(Place(B.o), Turn(B.f));

			const double L = Game.hall.lamp[I], Beat = L > 0 ? (0.55 + 0.45 * FMath::Sin(Clock * 22)) * FMath::Min(1.0, L * 2) : 0;
			GoalLight[I]->SetScalarParameterValue(TEXT("Nits"), static_cast<float>(kWhite * (0.02 + 9 * Beat)));
			GoalGlow[I]->SetIntensity(static_cast<float>(2600 * Beat));
		}
		Put(*FlatShape, 0, P.flat, Flat);
		Put(*AirShape, 0, P.air, Air);
		AirShape->SetWorldLocation(FVector(0, 0, P.city ? kTown : 0));
		if (Town)
		{
			if (Built != Game.outside) Clear();
			Town->SetVisibility(P.city);
			Door->SetVisibility(P.gate > 0);
			DoorLight->SetVisibility(P.gate > 0);
			DoorLight->SetIntensity(static_cast<float>(900 * P.gate));
		}

		const float Party01 = Game.hall.show > 0 ? static_cast<float>((0.5 + 0.5 * FMath::Sin(Clock * 14)) * FMath::Min(1.0, Game.hall.show)) : 0.f;
		for (int32 I = 0; I < 4; I++) Party[I]->SetIntensity(Party01 * 900000.f);
		for (USpotLightComponent* L : Lamps) L->SetIntensity(kLamp * static_cast<float>(P.dim));

		if (CrowdSkin)
		{
			const FVector Eye = Place(P.cam.p), Way = Place(P.puck.o) - Eye;
			CrowdSkin->SetVectorParameterValue(TEXT("Puck"), FLinearColor(static_cast<float>(Way.X), static_cast<float>(Way.Y), static_cast<float>(Way.Z)));
			CrowdSkin->SetVectorParameterValue(TEXT("Mood"), FLinearColor(static_cast<float>(Game.hall.hum), static_cast<float>(FMath::Min(1.0, Game.hall.cheer)), static_cast<float>(Game.hall.groan), static_cast<float>(Clock)));
			CrowdSkin->SetVectorParameterValue(TEXT("House"), FLinearColor(0.27f, 0.285f, 0.33f) * static_cast<float>(kWhite * 0.3 * (0.25 + 0.75 * P.dim)));
			CrowdSkin->SetVectorParameterValue(TEXT("Lights"), Party[0]->GetLightColor() * (0.55f * Party01 * kWhite));
		}

		const std::vector<fsh::Marks::Square> New = Game.marks.changed();
		if (!New.empty()) RepaintMarks(Marks, Game.marks, New);
		if (Game.boardChanged())
		{
			const auto Renew = [this](UTexture2D*& T, UMaterialInstanceDynamic* M, const fsh::Image& Picture, bool bRepeat)
			{
				if (T) { Repaint(T, Picture, 0, 0, Picture.w, Picture.h); return; }
				T = Keep(MakeTexture(Picture, true, false, bRepeat));
				M->SetTextureParameterValue(TEXT("Map"), T);
			};
			Renew(Board, BoardSkin, fsh::scoreboardPicture(Match(), Game.hall.name, Game.hall.message.until > Game.now() ? &Game.hall.message : nullptr, Game.now()), false);
			Renew(Ribbon, RibbonSkin, fsh::ribbonPicture(Match()), true);
		}
		Clock += Seconds;
	}

	/** Letters and small pictures that were drawn for the first time go to the graphics card. */
	void Letters()
	{
		fsh::Atlas& A = Game.draw.atlas;
		if (!Atlas) Atlas = Keep(MakeTexture(A.image, true, false));
		else if (A.changed()) Repaint(Atlas, A.image, A.dirty[0], A.dirty[1], A.dirty[2] - A.dirty[0], A.dirty[3] - A.dirty[1]);
		A.taken();
	}

	/** While a match is made ready: black, the name, and how far it is. */
	void Curtain()
	{
		fsh::Draw& D = Game.draw;
		D.clipOff();
		D.alpha = 1; D.dx = D.dy = 0;
		D.rect(0, 0, D.W, D.H, { 0.02f, 0.025f, 0.035f });
		D.text("bold", "FULL STRENGTH HOCKEY", D.W / 2, D.H * 0.47, D.rem * 3, { 0.95f, 0.96f, 0.97f }, fsh::Align::Centre, 0.06);
		const double Wide = D.rem * 16, Part01 = JobsAtStart ? 1.0 - static_cast<double>(Jobs.Num()) / JobsAtStart : 1.0;
		D.rect(D.W / 2 - Wide / 2, D.H * 0.54, Wide, D.rem * 0.14, { 0.2f, 0.22f, 0.26f });
		D.rect(D.W / 2 - Wide / 2, D.H * 0.54, Wide * Part01, D.rem * 0.14, { 0.95f, 0.96f, 0.97f });
	}

	static constexpr float kLamp = 47000.f;             // candela, straight down
};

AFshStage::AFshStage()
{
	PrimaryActorTick.bCanEverTick = false;              // the player's controller calls Frame(), before the camera is asked
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	Camera = CreateDefaultSubobject<UCameraComponent>(TEXT("Camera"));
	Camera->SetupAttachment(RootComponent);
	Camera->bConstrainAspectRatio = false;
	Camera->bOverrideAspectRatioAxisConstraint = true;
	Camera->SetAspectRatioAxisConstraint(EAspectRatioAxisConstraint::AspectRatio_MaintainXFOV);
	Speaker = CreateDefaultSubobject<UFshSpeaker>(TEXT("Speaker"));
	Speaker->SetupAttachment(RootComponent);

	FPostProcessSettings& S = Camera->PostProcessSettings;
	S.bOverride_AutoExposureMethod = true;
	S.AutoExposureMethod = AEM_Manual;                  // the lamps never change, so the exposure need not either
	S.bOverride_AutoExposureApplyPhysicalCameraExposure = true;
	S.AutoExposureApplyPhysicalCameraExposure = false;
	S.bOverride_AutoExposureBias = true;
	S.AutoExposureBias = FMath::Log2(1.2f / (kWhite * 1.15f)); // white ice lands just under white on the screen
	S.bOverride_BloomIntensity = true;
	S.BloomIntensity = 0.5f;
	S.bOverride_VignetteIntensity = true;
	S.VignetteIntensity = 0.3f;
	S.bOverride_FilmGrainIntensity = true;
	S.FilmGrainIntensity = 0.06f;
	S.bOverride_LensFlareIntensity = true;
	S.bOverride_SceneFringeIntensity = true;
	S.bOverride_DepthOfFieldFocalDistance = true;
	S.bOverride_DepthOfFieldFstop = true;
	S.bOverride_DepthOfFieldSqueezeFactor = true;
	S.bOverride_MotionBlurAmount = true;
	S.MotionBlurAmount = 0.3f;
}

void AFshStage::BeginPlay()
{
	Super::BeginPlay();
	Parts = MakePimpl<FParts>(*this);
	if (!Parts->Open())
	{
		UE_LOG(LogHockey, Error, TEXT("%s"), *Problem);
		Parts.Reset();
		return;
	}
	Speaker->Listen(&Parts->Game.mixer);
	Speaker->Start();
}

void AFshStage::EndPlay(const EEndPlayReason::Type Reason)
{
	Speaker->Listen(nullptr);                           // nobody may ask the mixer for sound once it is gone
	Speaker->Stop();
	Parts.Reset();
	fsh::supplies.read = nullptr;
	Super::EndPlay(Reason);
}

void AFshStage::CalcCamera(float DeltaTime, FMinimalViewInfo& OutResult)
{
	Super::CalcCamera(DeltaTime, OutResult);
	OutResult.PerspectiveNearClipPlane = static_cast<float>(FMath::Max(1.0, Near * 100));
}

fsh::Show* AFshStage::Game() const { return Parts ? &Parts->Game : nullptr; }

void AFshStage::Frame(double Seconds, const FVector2D& Size)
{
	if (!Parts || Size.X < 16 || Size.Y < 16) return;
	FParts& P = *Parts;
	if (P.Dressed != P.Game.staged) P.Prepare();
	const bool bBusy = !P.Jobs.IsEmpty();
	const double Until = FPlatformTime::Seconds() + 0.012;
	while (!P.Jobs.IsEmpty() && FPlatformTime::Seconds() < Until)
	{
		const TFunction<void()> Job = MoveTemp(P.Jobs[0]);
		P.Jobs.RemoveAt(0);
		Job();
	}
	P.Quality();
	const bool bWait = bBusy && !P.Game.fitting.on;
	P.Game.frame(bWait ? 0.0 : Seconds, Size.X, Size.Y); // the match waits until everybody is dressed
	if (P.Dressed == P.Game.staged)
	{
		P.Studio();
		P.See(P.Game.picture, Size.X / Size.Y);
		P.Players(P.Game.picture);
		P.Rest(P.Game.picture, Seconds);
	}
	if (bWait) P.Curtain();
	P.Letters();
}

void AFshStage::Paint(UCanvas& Canvas) const
{
	if (!Parts || !Parts->Atlas || !Parts->Atlas->GetResource() || !Canvas.Canvas) return;
	const std::vector<fsh::Corner>& List = Parts->Game.draw.list;
	if (List.size() < 3) return;
	const auto Colour = [](const fsh::Colour& C)
	{
		const auto Byte = [](float V) { return static_cast<uint8>(FMath::Clamp(V, 0.f, 1.f) * 255.f + 0.5f); };
		FLinearColor L(FColor(Byte(C.r), Byte(C.g), Byte(C.b)));
		L.A = FMath::Clamp(C.a, 0.f, 1.f);
		return L;
	};
	TArray<FCanvasUVTri> Triangles;
	Triangles.Reserve(static_cast<int32>(List.size() / 3));
	for (size_t I = 0; I + 2 < List.size(); I += 3)
	{
		const fsh::Corner &A = List[I], &B = List[I + 1], &C = List[I + 2];
		FCanvasUVTri& T = Triangles.AddDefaulted_GetRef();
		T.V0_Pos = FVector2D(A.x, A.y); T.V0_UV = FVector2D(A.u, A.v); T.V0_Color = Colour(A.c);
		T.V1_Pos = FVector2D(B.x, B.y); T.V1_UV = FVector2D(B.u, B.v); T.V1_Color = Colour(B.c);
		T.V2_Pos = FVector2D(C.x, C.y); T.V2_UV = FVector2D(C.u, C.v); T.V2_Color = Colour(C.c);
	}
	FCanvasTriangleItem Item(Triangles, Parts->Atlas->GetResource());
	Item.BlendMode = SE_BLEND_Translucent;
	Canvas.DrawItem(Item);
}
