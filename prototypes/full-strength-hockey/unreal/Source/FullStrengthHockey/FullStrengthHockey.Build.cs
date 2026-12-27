// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
using UnrealBuildTool;

// Core: the hockey. Show: menus, cameras, sound and pictures. Both are plain C++ that knows nothing of Unreal.
// Unreal: the thin part that shows them.
public class FullStrengthHockey : ModuleRules
{
	public FullStrengthHockey(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.NoPCHs;                 // Core and Show stay free of the engine's headers and macros
		bUseUnity = false;
		FPSemantics = FPSemanticsMode.Precise;          // the match runs the same everywhere
		OptimizeCode = CodeOptimization.Always;         // the hockey is quick in the editor too
		CppCompileWarningSettings.ShadowVariableWarningLevel = WarningLevel.Off;
		CppCompileWarningSettings.UnreachableCodeWarningLevel = WarningLevel.Off;
		PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "InputCore", "RenderCore", "RHI", "AudioMixer", "ProceduralMeshComponent" });
		PrivateDependencyModuleNames.AddRange(new string[] { "Slate", "SlateCore", "ApplicationCore", "ImageCore" });
	}
}
