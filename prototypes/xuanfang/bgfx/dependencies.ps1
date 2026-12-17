param([switch]$Download)
$ErrorActionPreference='Stop'
$root=(Resolve-Path (Join-Path $PSScriptRoot '../../..')).Path
Set-Location $root
$target=Join-Path $root '.cache/xuanbench/bgfx'
New-Item -ItemType Directory -Force -Path $target | Out-Null
if ($Download) {
 foreach($repo in @('bgfx','bx','bimg')) {
  & curl.exe -L --fail -o "$target/$repo.tar.gz" "https://codeload.github.com/bkaradzic/$repo/tar.gz/refs/heads/master"
  if ($LASTEXITCODE -ne 0) { throw "Download failed: $repo" }
  & python "$PSScriptRoot/../unpack.py" "$target/$repo.tar.gz" "$target/$repo"
  if ($LASTEXITCODE -ne 0) { throw 'Source extraction failed' }
 }
}
Push-Location "$target/bgfx"
try {
 & ../bx/tools/bin/windows/genie.exe vs2022
 if ($LASTEXITCODE -ne 0) { throw 'GENie failed' }
 $env:CL='/utf-8'
 $msbuild='C:/Program Files/Microsoft Visual Studio/2022/Community/MSBuild/Current/Bin/MSBuild.exe'
 foreach($project in @('bgfx','bimg')) {
  & $msbuild ".build/projects/vs2022/$project.vcxproj" /p:Configuration=Release /p:Platform=x64 /m /v:minimal
  if ($LASTEXITCODE -ne 0) { throw "Build failed: $project" }
 }
} finally { Pop-Location }
