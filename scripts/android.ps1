<#
  Runs an Android build command from a short drive letter.

  Why: React Native's C++ builds (reanimated, via expo-router) embed the project path twice in
  object-file paths. From C:\Users\<you>\Projects\fitness-app that exceeds Windows' 260-char
  limit and ninja fails with "mkdir(...): No such file or directory". Mapping the project to
  W:\ with `subst` (no admin needed) keeps paths short.

  Usage (from the project folder):
    .\scripts\android.ps1                     # npx expo run:android (dev build, device/emulator)
    .\scripts\android.ps1 run:android --device
    .\scripts\android.ps1 run:android --variant release --device
    .\scripts\android.ps1 assemble            # just compile a debug APK
#>
param([Parameter(ValueFromRemainingArguments = $true)][string[]]$Args)

$ErrorActionPreference = 'Stop'
$Drive = 'W:'
$Project = Split-Path -Parent $PSScriptRoot

# Map W: to the project if it isn't already.
$mapping = (subst) | Where-Object { $_ -like "$Drive\*" }
if (-not $mapping) {
  subst $Drive $Project
} elseif ($mapping -notlike "*=> $Project") {
  throw "$Drive is already mapped elsewhere: $mapping. Run 'subst $Drive /D' first."
}

if (-not $env:ANDROID_HOME) { $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk" }
if (-not $env:JAVA_HOME) { $env:JAVA_HOME = 'C:\Program Files\Eclipse Adoptium\jdk-21.0.3.9-hotspot' }
$env:Path = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:Path"

# Only build the ABIs we use: arm64 (Pixel) and x86_64 (emulator). Halves native build time.
$env:ORG_GRADLE_PROJECT_reactNativeArchitectures = 'arm64-v8a,x86_64'

Push-Location "$Drive\"
try {
  if ($Args.Count -gt 0 -and $Args[0] -eq 'assemble') {
    if (-not (Test-Path "$Drive\android")) { npx expo prebuild --platform android --no-install }
    Push-Location "$Drive\android"
    try { .\gradlew.bat assembleDebug --console=plain } finally { Pop-Location }
  } elseif ($Args.Count -gt 0) {
    npx expo @Args
  } else {
    npx expo run:android
  }
  exit $LASTEXITCODE
} finally {
  Pop-Location
}
