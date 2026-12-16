param(
    [string]$Engine='E:\Epic Games\UE_5.9',
    [ValidateSet('Lahai','Xuanfang','Rinascita')][string]$Level='Lahai'
)
$editor=Join-Path $Engine 'Engine\Binaries\Win64\UnrealEditor.exe'
$ErrorActionPreference='Stop'
if (Get-NetTCPConnection -LocalPort 18759 -State Listen -ErrorAction SilentlyContinue) {
    throw 'Port 18759 is in use. Close the existing server before starting another session.'
}
$flags=@(('"' + (Join-Path $PSScriptRoot 'Valley.uproject') + '"'),"/Game/Valley/$Level",'-NoSplash','-NoSound','-NoP4','-NoLiveCoding','-Unattended','-RenderOffscreen','-ModelContextProtocolStartServer','-ModelContextProtocolPort=18759','-NoRestoreOpenAssetTabs','-NoShaderWorkerDebugInfo','-NoAutoRecompile','-NoEpicPortal','-NoLoadStartupPackages','-ExecCmds="t.MaxFPS 24"')
$p=Start-Process -FilePath $editor -ArgumentList $flags -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru
$p.Id
