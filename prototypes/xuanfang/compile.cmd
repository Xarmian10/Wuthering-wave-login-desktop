@echo off
setlocal
cd /d "%~dp0..\.."
call "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars64.bat" >nul
if errorlevel 1 exit /b 1
set "bench=.cache\xuanbench"
if not exist "%bench%\bin\assets" mkdir "%bench%\bin\assets"
fxc /nologo /O3 /T vs_5_0 /E VSMain /Fo "%bench%\bin\assets\vs.cso" prototypes\xuanfang\common\scene.hlsl
if errorlevel 1 exit /b 1
fxc /nologo /O3 /T ps_5_0 /E PSMain /Fo "%bench%\bin\assets\ps.cso" prototypes\xuanfang\common\scene.hlsl
if errorlevel 1 exit /b 1
cl /nologo /std:c++17 /utf-8 /O2 /MD /EHsc /Fo"%bench%\observe.obj" prototypes\xuanfang\common\observe.cpp /Fe:"%bench%\bin\observe.exe"
exit /b %errorlevel%
