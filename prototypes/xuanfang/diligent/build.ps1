$ErrorActionPreference='Stop'
$root=(Resolve-Path "$PSScriptRoot\..\..\..").Path
$cache=Join-Path $root '.cache\xuanbench\diligent'
$bin=Join-Path $root '.cache\xuanbench\bin'
New-Item -ItemType Directory -Force $bin | Out-Null
$vc='C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars64.bat'
$cmd='call "'+$vc+'" >nul && cl.exe /nologo /std:c++17 /O2 /MT /EHsc /utf-8 /DPLATFORM_WIN32=1 /DENGINE_DLL=1 /I"'+$cache+'\DiligentCore-2.5.6" "'+$PSScriptRoot+'\backend.cpp" "'+$root+'\prototypes\xuanfang\common\bench.cpp" /Fe:"'+$bin+'\xuan-diligent.exe" /link /SUBSYSTEM:CONSOLE user32.lib gdi32.lib psapi.lib pdh.lib dwmapi.lib d3d11.lib'
Push-Location $cache
try { & cmd.exe /d /s /c $cmd; if($LASTEXITCODE -ne 0){exit $LASTEXITCODE} } finally { Pop-Location }
Copy-Item "$cache\runtimes\win-x64\native\GraphicsEngineD3D11.dll" $bin -Force

