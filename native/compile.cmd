@echo off
setlocal
cd /d "%~dp0.."
call "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars64.bat" >nul
if errorlevel 1 exit /b 1
set "out=outputs\WuwaLogin-2.0.5"
set "sdk=.cache\xuanbench\diligent\DiligentCore-2.5.6"
fxc /nologo /O3 /T vs_5_0 /E VSMain /Fo "%out%\assets\vs.cso" native\scene.hlsl
if errorlevel 1 exit /b 1
fxc /nologo /O3 /T ps_5_0 /E PSMain /Fo "%out%\assets\ps.cso" native\scene.hlsl
if errorlevel 1 exit /b 1
fxc /nologo /O3 /T vs_5_0 /E SkyVS /Fo "%out%\assets\sky-vs.cso" native\rinascita.hlsl
if errorlevel 1 exit /b 1
fxc /nologo /O3 /T ps_5_0 /E SkyPS /Fo "%out%\assets\sky-ps.cso" native\rinascita.hlsl
if errorlevel 1 exit /b 1
rc /nologo /fo .cache\v2\version.res native\version.rc
if errorlevel 1 exit /b 1
cl /nologo /std:c++20 /utf-8 /O2 /MT /EHsc /Fo.cache\v2\observe.obj prototypes\xuanfang\common\observe.cpp /Fe:.cache\v2\observe.exe
if errorlevel 1 exit /b 1
cl /nologo /std:c++20 /O2 /MT /MP4 /EHsc /utf-8 /DUNICODE /D_UNICODE /DPLATFORM_WIN32=1 /DENGINE_DLL=1 /I"%sdk%" /I.cache\webview\build\native\include /Fo.cache\v2\ native\main.cpp native\settings.cpp native\shell.cpp native\renderer.cpp native\config.cpp /Fe:"%out%\WuwaLogin.exe" /link /SUBSYSTEM:WINDOWS /MANIFEST:EMBED /MANIFESTDEPENDENCY:"type='win32' name='Microsoft.Windows.Common-Controls' version='6.0.0.0' processorArchitecture='amd64' publicKeyToken='6595b64144ccf1df' language='*'" .cache\v2\version.res user32.lib gdi32.lib ole32.lib shell32.lib advapi32.lib uuid.lib wtsapi32.lib dwmapi.lib d3d11.lib windowscodecs.lib .cache\webview\build\native\x64\WebView2LoaderStatic.lib version.lib shlwapi.lib
exit /b %errorlevel%

