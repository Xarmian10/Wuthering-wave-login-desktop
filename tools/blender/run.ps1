param(
    [string]$Script = "$PSScriptRoot\wall_study.py",
    [string]$Blender = $env:BLENDER_EXE,
    [string[]]$ScriptArgs = @()
)
$ErrorActionPreference = 'Stop'
if (-not $Blender) {
    $Blender = (Get-Command blender.exe -ErrorAction SilentlyContinue).Source
}
if (-not $Blender) {
    $keys = @('HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*',
              'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*')
    $install = Get-ItemProperty $keys -ErrorAction SilentlyContinue |
        Where-Object { $_.DisplayName -eq 'Blender' -and $_.InstallLocation } |
        Sort-Object { [version]$_.DisplayVersion } -Descending | Select-Object -First 1
    if ($install) { $Blender = Join-Path $install.InstallLocation 'blender.exe' }
}
if (-not $Blender) { throw 'Set BLENDER_EXE or specify -Blender <path to blender.exe>.' }
& $Blender --background --factory-startup --python-exit-code 1 --python (Resolve-Path -LiteralPath $Script).Path -- @ScriptArgs
if ($LASTEXITCODE -ne 0) { throw "Blender exited with code $LASTEXITCODE" }
