param(
    [int]$MonitorX=0,
    [int]$Seconds=30,
    [int]$Warmup=10,
    [int]$Fps=30,
    [switch]$SmallPools,
    [string]$OutputDir=".cache/xuanbench/results-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
)
$ErrorActionPreference='Stop'
Set-Location (Resolve-Path "$PSScriptRoot/../..")
$bin='.cache/xuanbench/bin'
New-Item -ItemType Directory -Path $OutputDir -ErrorAction Stop | Out-Null
$order='bgfx','diligent','diligent','bgfx','diligent','bgfx','bgfx','diligent'
if($SmallPools){$order='bgfx-small','diligent','diligent','bgfx-small'}
$index=0
foreach($name in $order){
    $index++
    $prefix=Join-Path $OutputDir ("{0:00}-{1}" -f $index,$name)
    $wall=Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe' AND CommandLine LIKE '%WuwaLogin%' AND CommandLine LIKE '%--type=gpu-process%'" | Select-Object -First 1 -ExpandProperty ProcessId
    if(!$wall){$wall=0}
    Write-Host "$(Get-Date -Format HH:mm:ss) $prefix  wallpaper GPU pid=$wall"
    & "$bin/observe.exe" "$bin/xuan-$name.exe" $Seconds $Warmup $Fps $prefix $MonitorX $wall
    if($LASTEXITCODE -ne 0){throw "Test $index failed with exit code $LASTEXITCODE"}
    Get-Content "$prefix.run.csv" | Select-Object -Last 1
}
