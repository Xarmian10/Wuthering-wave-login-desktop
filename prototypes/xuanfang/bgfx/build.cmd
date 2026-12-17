@echo off
setlocal
set "profile="
set "extra="
if /I "%~1"=="small" (
  set "profile=-small"
  set "extra=/DXUAN_SMALL_POOLS"
)
call "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars64.bat" >nul
if errorlevel 1 exit /b %errorlevel%
cd /d "%~dp0..\..\.."
if not exist .cache\xuanbench\bin mkdir .cache\xuanbench\bin
cl /nologo /std:c++17 /utf-8 /O2 /MT /EHsc %extra% /I.cache\xuanbench\bgfx\bgfx\include /I.cache\xuanbench\bgfx\bx\include /Fo.cache\xuanbench\bgfx\ prototypes\xuanfang\common\bench.cpp prototypes\xuanfang\bgfx\backend.cpp /Fe:.cache\xuanbench\bin\xuan-bgfx%profile%.exe /link /SUBSYSTEM:CONSOLE /LIBPATH:.cache\xuanbench\bgfx\bgfx\.build\win64_vs2022\bin bgfxRelease.lib bimgRelease.lib bxRelease.lib user32.lib gdi32.lib psapi.lib pdh.lib dwmapi.lib d3d11.lib dxgi.lib dxguid.lib d3dcompiler.lib ole32.lib windowscodecs.lib shell32.lib
exit /b %errorlevel%

