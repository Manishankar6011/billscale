$ErrorActionPreference = "Stop"
$env:JAVA_HOME = "C:\Program Files\Microsoft\jdk-17.0.10.7-hotspot"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"

$gradleBat = Get-ChildItem "$env:USERPROFILE\.gradle\wrapper\dists" -Recurse -Filter "gradle.bat" |
    Sort-Object FullName -Descending |
    Select-Object -First 1 -ExpandProperty FullName

if (-not $gradleBat) {
    throw "Gradle binary not found in $env:USERPROFILE\.gradle\wrapper\dists"
}

Push-Location $PSScriptRoot
try {
    & $gradleBat bundleRelease --no-daemon
    Write-Host ""
    Write-Host "AAB generated at: $PSScriptRoot\app\build\outputs\bundle\release\app-release.aab" -ForegroundColor Green
} finally {
    Pop-Location
}
