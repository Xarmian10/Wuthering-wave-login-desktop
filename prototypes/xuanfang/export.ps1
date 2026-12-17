param(
    [string]$Standard='.cache/xuanbench/series1',
    [string]$Small='.cache/xuanbench/series2'
)
$ErrorActionPreference='Stop'
Set-Location (Resolve-Path "$PSScriptRoot/../..")
$dest='outputs/Xuanfang-AB'
$cache='.cache/xuanbench'
$bin="$cache/bin"
foreach ($dir in @('assets','licenses','series1','series2')) {
    New-Item -ItemType Directory -Force "$dest/$dir" | Out-Null
}
Copy-Item "$bin/*.exe","$bin/*.dll" "$dest/"
Copy-Item "$bin/assets/*" "$dest/assets/"
Copy-Item "$Standard/*.csv" "$dest/series1/"
Copy-Item "$Small/*.csv" "$dest/series2/"
foreach($lib in @('bgfx','bx','bimg')){
    Copy-Item "$cache/bgfx/$lib/LICENSE" "$dest/licenses/$lib.txt"
}
Copy-Item "$cache/diligent/DiligentCore-2.5.6/License.txt" "$dest/licenses/DiligentCore.txt"
Copy-Item 'LICENSES.txt' "$dest/licenses/project.txt"
Add-Type -AssemblyName System.Drawing
foreach($time in @('1.86','6.25')){
    foreach($framework in @('bgfx','diligent')){
        $imagePath="$cache/$framework-$time.bmp"
        & "$dest/xuan-$framework.exe" --capture $imagePath $time
        if($LASTEXITCODE -ne 0){throw "Capture $framework failed, code $LASTEXITCODE"}
        $im=[Drawing.Bitmap]::FromFile((Resolve-Path $imagePath))
        try { $im.Save("$PWD/$dest/$framework-$time.png",[Drawing.Imaging.ImageFormat]::Png) }
        finally { $im.Dispose() }
    }
}
& node "$PSScriptRoot/compare.mjs"
if($LASTEXITCODE -ne 0){exit $LASTEXITCODE}
