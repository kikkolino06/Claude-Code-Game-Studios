// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#include "FshPlay.h"
#include "../Show/FshShow.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/LocalPlayer.h"
#include "Engine/World.h"
#include "Framework/Application/IInputProcessor.h"
#include "Framework/Application/SlateApplication.h"
#include "FshStage.h"
#include "GameFramework/ForceFeedbackEffect.h"
#include "GameFramework/GameUserSettings.h"
#include "Camera/PlayerCameraManager.h"
#include "InputCoreTypes.h"
#include "Kismet/KismetSystemLibrary.h"

namespace
{
	struct FKeyName { FKey Key; const char* Code; };
	/** Unreal's keys, by the names the game knows. */
	const TArray<FKeyName>& Keys()
	{
		static const TArray<FKeyName> List = {
			{ EKeys::A, "KeyA" }, { EKeys::B, "KeyB" }, { EKeys::C, "KeyC" }, { EKeys::D, "KeyD" }, { EKeys::E, "KeyE" }, { EKeys::F, "KeyF" }, { EKeys::G, "KeyG" }, { EKeys::H, "KeyH" }, { EKeys::I, "KeyI" },
			{ EKeys::J, "KeyJ" }, { EKeys::K, "KeyK" }, { EKeys::L, "KeyL" }, { EKeys::M, "KeyM" }, { EKeys::N, "KeyN" }, { EKeys::O, "KeyO" }, { EKeys::P, "KeyP" }, { EKeys::Q, "KeyQ" }, { EKeys::R, "KeyR" },
			{ EKeys::S, "KeyS" }, { EKeys::T, "KeyT" }, { EKeys::U, "KeyU" }, { EKeys::V, "KeyV" }, { EKeys::W, "KeyW" }, { EKeys::X, "KeyX" }, { EKeys::Y, "KeyY" }, { EKeys::Z, "KeyZ" },
			{ EKeys::Up, "ArrowUp" }, { EKeys::Down, "ArrowDown" }, { EKeys::Left, "ArrowLeft" }, { EKeys::Right, "ArrowRight" }, { EKeys::LeftShift, "ShiftLeft" }, { EKeys::RightShift, "ShiftRight" },
			{ EKeys::SpaceBar, "Space" }, { EKeys::Enter, "Enter" }, { EKeys::Escape, "Escape" }, { EKeys::BackSpace, "Backspace" }, { EKeys::Tab, "Tab" }, { EKeys::LeftControl, "ControlLeft" }, { EKeys::RightControl, "ControlRight" },
			{ EKeys::NumPadZero, "Numpad0" }, { EKeys::NumPadOne, "Numpad1" }, { EKeys::NumPadTwo, "Numpad2" }, { EKeys::NumPadThree, "Numpad3" }, { EKeys::NumPadFour, "Numpad4" }, { EKeys::NumPadFive, "Numpad5" },
			{ EKeys::NumPadSix, "Numpad6" }, { EKeys::NumPadSeven, "Numpad7" }, { EKeys::NumPadEight, "Numpad8" }, { EKeys::NumPadNine, "Numpad9" }, { EKeys::Add, "NumpadAdd" }, { EKeys::Decimal, "NumpadDecimal" },
			{ EKeys::Semicolon, "Semicolon" }, { EKeys::LeftBracket, "BracketLeft" }, { EKeys::RightBracket, "BracketRight" },
			{ EKeys::LeftMouseButton, "Mouse0" }, { EKeys::MiddleMouseButton, "Mouse1" }, { EKeys::RightMouseButton, "Mouse2" }
		};
		return List;
	}
	const FKey PadButtons[16] = {
		EKeys::Gamepad_FaceButton_Bottom, EKeys::Gamepad_FaceButton_Right, EKeys::Gamepad_FaceButton_Left, EKeys::Gamepad_FaceButton_Top,
		EKeys::Gamepad_LeftShoulder, EKeys::Gamepad_RightShoulder, EKeys::Gamepad_LeftTrigger, EKeys::Gamepad_RightTrigger, EKeys::Gamepad_Special_Left, EKeys::Gamepad_Special_Right,
		EKeys::Gamepad_LeftThumbstick, EKeys::Gamepad_RightThumbstick, EKeys::Gamepad_DPad_Up, EKeys::Gamepad_DPad_Down, EKeys::Gamepad_DPad_Left, EKeys::Gamepad_DPad_Right
	};
}

/** Listens to every gamepad there is, so that two people can play on one screen, and to typed letters. */
class FFshPads : public IInputProcessor
{
public:
	virtual void Tick(const float DeltaTime, FSlateApplication& SlateApp, TSharedRef<ICursor> Cursor) override {}
	virtual const TCHAR* GetDebugName() const override { return TEXT("FullStrengthHockey"); }
	virtual bool HandleKeyDownEvent(FSlateApplication& SlateApp, const FKeyEvent& Event) override
	{
		if (Event.GetKey().IsGamepadKey()) { Button(Event, true); return false; }
		const uint32 C = Event.GetCharacter();
		if (C >= 'A' && C <= 'Z') Letters += static_cast<char>(Event.IsShiftDown() ? C : C + 32);
		else if ((C >= '0' && C <= '9') || C == ' ' || C == '.' || C == '-' || C == '\'') Letters += static_cast<char>(C);
		else if (Event.GetKey() == EKeys::BackSpace) Letters += '\b';
		return false;
	}
	virtual bool HandleKeyUpEvent(FSlateApplication& SlateApp, const FKeyEvent& Event) override
	{
		if (Event.GetKey().IsGamepadKey()) Button(Event, false);
		return false;
	}
	virtual bool HandleAnalogInputEvent(FSlateApplication& SlateApp, const FAnalogInputEvent& Event) override
	{
		fsh::Gamepad& P = Of(Event.GetInputDeviceId());
		const FKey Key = Event.GetKey();
		const double V = Event.GetAnalogValue();
		if (Key == EKeys::Gamepad_LeftX) P.lx = V;
		else if (Key == EKeys::Gamepad_LeftY) P.ly = V;
		else if (Key == EKeys::Gamepad_RightX) P.rx = V;
		else if (Key == EKeys::Gamepad_RightY) P.ry = V;
		return false;
	}

	std::vector<fsh::Gamepad> States;
	std::string Letters;

private:
	TArray<FInputDeviceId> Devices;
	fsh::Gamepad& Of(FInputDeviceId Device)
	{
		int32 I = Devices.Find(Device);
		if (I == INDEX_NONE) { I = Devices.Add(Device); States.emplace_back(); }
		return States[static_cast<size_t>(I)];
	}
	void Button(const FKeyEvent& Event, bool bDown)
	{
		for (int32 I = 0; I < 16; I++) if (Event.GetKey() == PadButtons[I]) Of(Event.GetInputDeviceId()).button[I] = bDown;
	}
};

AFshController::AFshController()
{
	bShowMouseCursor = true;
	bAutoManageActiveCameraTarget = false;
}

void AFshController::BeginPlay()
{
	Super::BeginPlay();
	if (!IsLocalController()) return;
	Stage = GetWorld()->SpawnActor<AFshStage>();
	SetViewTarget(Stage);
	FInputModeGameAndUI Mode;
	Mode.SetHideCursorDuringCapture(false);
	Mode.SetLockMouseToViewportBehavior(EMouseLockMode::DoNotLock);
	SetInputMode(Mode);
	if (FSlateApplication::IsInitialized())
	{
		Pads = MakeShared<FFshPads>();
		FSlateApplication::Get().RegisterInputPreProcessor(Pads);
	}
}

void AFshController::EndPlay(const EEndPlayReason::Type Reason)
{
	if (Pads && FSlateApplication::IsInitialized()) FSlateApplication::Get().UnregisterInputPreProcessor(Pads);
	Pads.Reset();
	Super::EndPlay(Reason);
}

void AFshController::Listen()
{
	fsh::Show& Game = *Stage->Game();
	fsh::Controls& Hands = Game.controls;
	const bool bHere = !FSlateApplication::IsInitialized() || FSlateApplication::Get().IsActive();
	if (!bHere) { Hands.letGo(); return; }              // he is in another window
	for (const FKeyName& K : Keys())
	{
		if (WasInputKeyJustPressed(K.Key)) Hands.press(K.Code);
		else if (Hands.down.count(K.Code) && !IsInputKeyDown(K.Key)) Hands.release(K.Code);
	}
	if (WasInputKeyJustPressed(EKeys::MouseScrollUp)) Game.wheel -= 1;
	if (WasInputKeyJustPressed(EKeys::MouseScrollDown)) Game.wheel += 1;
	float X = 0, Y = 0;
	if (GetMousePosition(X, Y) && FVector2D(X, Y) != MouseWas) { MouseWas = FVector2D(X, Y); Hands.point(X, Y); }
	if (Pads)
	{
		for (size_t I = 0; I < Pads->States.size(); I++) Hands.pad(static_cast<int>(I), Pads->States[I]);
		if (!Pads->Letters.empty()) Game.type(Pads->Letters);
		Pads->Letters.clear();
	}
	// the pointer rests while the hands are on keys or a gamepad
	CurrentMouseCursor = Hands.device == "mouse" || Hands.idle < 0.4 ? EMouseCursor::Default : EMouseCursor::None;
}

void AFshController::PlayerTick(float DeltaTime)
{
	Super::PlayerTick(DeltaTime);
	if (!Stage) return;
	fsh::Show* Game = Stage->Game();
	if (!Game) return;
	Listen();
	int32 W = 0, H = 0;
	GetViewportSize(W, H);
	Stage->Frame(DeltaTime, FVector2D(W, H));
	if (Stage->Cut() && PlayerCameraManager) PlayerCameraManager->SetGameCameraCutThisFrame();
	if (Game->wantsFull)
	{
		Game->wantsFull = false;
		if (UGameUserSettings* Set = GEngine ? GEngine->GetGameUserSettings() : nullptr)
		{
			const bool bWindow = Set->GetFullscreenMode() == EWindowMode::Windowed;
			Set->SetFullscreenMode(bWindow ? EWindowMode::WindowedFullscreen : EWindowMode::Windowed);
			if (bWindow) Set->SetScreenResolution(Set->GetDesktopResolution());
			Set->ApplyResolutionSettings(false);
			Set->SaveSettings();
		}
	}
	if (Game->wantsOut)
	{
		Game->wantsOut = false;
		UKismetSystemLibrary::QuitGame(this, this, EQuitPreference::Quit, false);
	}
}

void AFshHud::DrawHUD()
{
	Super::DrawHUD();
	const AFshController* Owner = Cast<AFshController>(GetOwningPlayerController());
	if (!Canvas || !Owner || !Owner->Stage) return;
	if (Owner->Stage->Game()) { Owner->Stage->Paint(*Canvas); return; }
	DrawRect(FLinearColor::Black, 0, 0, Canvas->ClipX, Canvas->ClipY);
	DrawText(Owner->Stage->Trouble(), FLinearColor::White, Canvas->ClipX * 0.1f, Canvas->ClipY * 0.45f, GEngine->GetLargeFont(), 1.4f);
}

AFshMode::AFshMode()
{
	PlayerControllerClass = AFshController::StaticClass();
	HUDClass = AFshHud::StaticClass();
	DefaultPawnClass = nullptr;                         // nobody walks about; the stage has the camera
}
