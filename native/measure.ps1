param([int]$MonitorX=0,[ValidateRange(5,600)][int]$Seconds=20,[int[]]$Scenes=@(0,1,2),[switch]$Adaptive)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
$exe=(Resolve-Path outputs/WuwaLogin-2.0.5/WuwaLogin.exe).Path
$observer=(Resolve-Path .cache/v2/observe.exe).Path
$folder=New-Item -ItemType Directory -Force -Path ".cache/v2/measure/$(Get-Date -Format yyyyMMdd-HHmmss)"
Push-Location $folder
try {
    foreach($id in $Scenes){
        if($id -notin 0,1,2){throw 'Unknown scene'}
        $stem=if($Adaptive){"$id"}else{"$id-fixed"}
        & $observer $exe $Seconds 4 30 $stem $MonitorX 0 | Out-Host
        if($LASTEXITCODE){Get-Content native-test.log;throw "Scene $id failed"}
        $run=Import-Csv "$stem.run.csv"
        $rows=@(Import-Csv "$stem.samples.csv" | Where-Object {
            [long]$_.time -ge [long]$run.begin -and [long]$_.time -le [long]$run.end
        })
        if($rows.Count -lt 2){throw 'Too few samples'}
        $span=[long]$run.end-[long]$run.begin
        $sampleSpan=[long]$rows[-1].time-[long]$rows[0].time
        $gpu=[long]$rows[-1].render_100ns-[long]$rows[0].render_100ns
        $result=[pscustomobject]@{
            scene=$id
            adaptive=$Adaptive.IsPresent
            samples=$rows.Count
            minVisible=[int]$run.min_visible
            fps=[math]::Round([int]$run.frames*1e7/$span,2)
            cpuPct=[math]::Round(100.*[long]$run.cpu/$span/[Environment]::ProcessorCount,3)
            privateMiB=[math]::Round(($rows|Measure-Object private_ws -Average).Average/1MB,1)
            commitMiB=[math]::Round(($rows|Measure-Object commit -Average).Average/1MB,1)
            workingSetMiB=[math]::Round(($rows|Measure-Object working_set -Average).Average/1MB,1)
            sharedGpuMiB=[math]::Round(($rows|Measure-Object gpu_shared -Average).Average/1MB,1)
            dedicatedGpuMiB=[math]::Round(($rows|Measure-Object gpu_dedicated -Average).Average/1MB,1)
            gpu3DPct=if($gpu -gt 0){[math]::Round(100.*$gpu/$sampleSpan,2)}
        }
        $result | Export-Csv summary.csv -Append
        $result
    }
} finally {Pop-Location}
Write-Host $folder.FullName
