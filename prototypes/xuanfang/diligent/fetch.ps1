$ErrorActionPreference='Stop'
$root=(Resolve-Path "$PSScriptRoot\..\..\..").Path
$cache=Join-Path $root '.cache\xuanbench\diligent'
New-Item -ItemType Directory -Force $cache | Out-Null
$source=Join-Path $cache 'v256.tar.gz'
$package=Join-Path $cache 'nuget.zip'
& curl.exe -L --fail --silent --show-error 'https://codeload.github.com/DiligentGraphics/DiligentCore/tar.gz/refs/tags/v2.5.6' -o $source
if($LASTEXITCODE -ne 0){exit $LASTEXITCODE}
& python "$PSScriptRoot/../unpack.py" $source "$cache/DiligentCore-2.5.6"
if($LASTEXITCODE -ne 0){exit $LASTEXITCODE}
& curl.exe -L --fail --silent --show-error 'https://api.nuget.org/v3-flatcontainer/diligentgraphics.diligentengine.core/2.5.6/diligentgraphics.diligentengine.core.2.5.6.nupkg' -o $package
if($LASTEXITCODE -ne 0){exit $LASTEXITCODE}
& python "$PSScriptRoot/../unpack.py" $package $cache
exit $LASTEXITCODE
