param([switch]$Bake,[switch]$Test,[switch]$DesktopTest)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path $PSScriptRoot)
$sdk='.cache/xuanbench/diligent'
if(!(Test-Path "$sdk/DiligentCore-2.5.6/Graphics") -or !(Test-Path "$sdk/runtimes/win-x64/native/GraphicsEngineD3D11.dll")){
    & pwsh -NoProfile -File prototypes/xuanfang/diligent/fetch.ps1
    if($LASTEXITCODE){throw 'Diligent setup failed'}
}
if($Bake -or !(Test-Path .cache/v2/terrain-layers/2-mask.rgba)){
    & node native/bake.mjs
    if($LASTEXITCODE){throw 'Bake failed'}
}
$out='outputs/WuwaLogin-2.0.5'
New-Item -ItemType Directory -Force -Path "$out/assets",'.cache/v2/test' | Out-Null
if(!(Test-Path '.cache/webview/build/native/x64/WebView2LoaderStatic.lib')){
    $version='1.0.3537.50'
    & curl.exe -L --fail --silent --show-error "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -o .cache/v2/webview.zip
    if($LASTEXITCODE){throw 'WebView2 SDK download failed'}
    & python native/webview.py
    if($LASTEXITCODE){throw 'WebView2 SDK setup failed'}
}
Copy-Item .cache/webview/LICENSE.txt "$out/WebView2-LICENSE.txt"
Copy-Item .cache/webview/NOTICE.txt "$out/WebView2-NOTICE.txt"
& node native/build-panel.mjs
if($LASTEXITCODE){throw 'Panel build failed'}
& node native/build-sky.mjs "$out/assets"
if($LASTEXITCODE){throw 'Sky mesh export failed'}
Copy-Item ".cache/v2/terrain-layers/*.jpg",".cache/v2/terrain-layers/*.rgba",'references/rinascita-sky.png' "$out/assets/"
Copy-Item "$sdk/runtimes/win-x64/native/GraphicsEngineD3D11.dll",'LICENSES.txt' "$out/"
Copy-Item "$sdk/DiligentCore-2.5.6/License.txt" "$out/Diligent-LICENSE.txt"
if(Test-Path 'native/使用说明.txt'){ Copy-Item 'native/使用说明.txt' "$out/" }
& ./native/compile.cmd
if($LASTEXITCODE){throw 'Native compilation failed'}
function Invoke-WallpaperStudy([string]$Argument) {
    $dir=(Resolve-Path .cache/v2/test).Path
    $proc=Start-Process -WindowStyle Hidden -FilePath (Resolve-Path "$out/WuwaLogin.exe").Path -WorkingDirectory $dir -ArgumentList $Argument -PassThru
    if(!$proc.WaitForExit(120000)){throw 'Test timeout'}
    Get-Content "$dir/native-test.log"
    Copy-Item "$dir/native-test.log" "$dir/$Argument.log"
    if($proc.ExitCode){throw "Native $Argument failed. Exit $($proc.ExitCode)"}
}
if($Test){Invoke-WallpaperStudy '--self-test'}
if($DesktopTest){Invoke-WallpaperStudy '--desktop-test'}
