# WuWaLogin

![Windows x64](https://img.shields.io/badge/Windows_10_%2F_11-x64-0078D4?style=flat-square) ![WebView2](https://img.shields.io/badge/WebView2-WebGL_2-137D72?style=flat-square) [![Version](https://img.shields.io/badge/version-1.4.0-525866?style=flat-square)](https://github.com/Xarmian10/Wuthering-wave-login-desktop/releases/download/v1.4.0/WuwaLogin-win-x64.zip)

[简体中文](./README.md) · **English**

WuWaLogin brings three landscapes inspired by the *Wuthering Waves* login screens to your Windows desktop. Watch the tide roll across Rinascita’s snowy shores, follow the fragments above Lahai-Roi, or see the lights of Xuanfang change at dusk. Each scene renders locally in real time on one or more monitors.

**[Download the portable Windows x64 build](https://github.com/Xarmian10/Wuthering-wave-login-desktop/releases/download/v1.4.0/WuwaLogin-win-x64.zip)** · [Releases](https://github.com/Xarmian10/Wuthering-wave-login-desktop/releases) · [Camera demo](#lahai-roi-camera-demo)

[![Rinascita’s vortex and tides](./previews/rinascita.jpg)](./outputs/Rinascita.mp4) | [![Lahai-Roi’s ring above the snowfields](./previews/night.jpg)](./outputs/Lahai-Roi.mp4) | [![Xuanfang’s suspended towers](./previews/xuanfang.jpg)](./outputs/Xuanfang.mp4)
:---: | :---: | :---:
[Rinascita](./outputs/Rinascita-lighting.jpg) | [Lahai-Roi](./outputs/comparison.jpg) | [Xuanfang](./outputs/Xuanfang-lighting.jpg)

Select an image to watch a clip or a scene name to compare all four lighting periods.

## Get started

1. Extract the entire ZIP into a permanent folder. When upgrading, exit the previous version from the system tray first.
2. Run `WuwaLogin.exe`. Choose a scene (壁纸场景), lighting mode (光照时段), and display (显示位置).
3. Select **Apply** (应用). Double-click the **鳴** icon in the system tray to reopen settings. Right-click to stop the wallpaper or exit.

> [!NOTE]
> Requires Windows 10 22H2 or Windows 11 x64, .NET Framework 4.8, and the [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). The executable includes the scenes and textures. Keep the three DLLs beside it. When WebGL 2 is unavailable, the app blends still images to follow the lighting cycle.

## Customize your wallpaper

- **Scenes** — Adjust vortex speed, tide period, and wave patterns in Rinascita. Tune the grid crest, brightness, and speed in Lahai-Roi. In Xuanfang, lighting changes across the buildings, sky, and lake together.
- **Lighting** — Each scene remembers its own fixed period, Shenzhen time schedule, or continuous cycle. The default schedule starts dawn at 06:35, day at 08:00, dusk at 17:30, and night at 18:05 (UTC+8).
- **Displays** — Choose 24, 30, or 60 FPS. The default is 30 FPS. Each display has a rendering cap of 1080p, 1440p, or 4K. All displays (全部屏幕) follows monitors as they connect and disconnect.
- **Shortcuts** — In the preview, press `S` for settings, `Esc` to close them, and Space to pause or resume. Use `1`–`4` for fixed lighting, `0` for the schedule, and `5` to cycle.

## Resource use and settings

Rendering stops on a monitor when ordinary windows cover its entire work area. Other monitors keep playing. Locking Windows or turning off the display suspends drawing across all monitors. Revealing the desktop resumes the scene at the current time. A manual pause stays in effect. Transparent overlays are ignored.

WuWaLogin loads assets on demand and releases scene-specific resources when you switch scenes. Visible scenes retain their original textures, real-time reflections, and selected frame rate. Settings live in `%LOCALAPPDATA%\WuwaLogin\WebView2`. Launch at sign-in is off by default. If enabled, turn it off before moving the app and enable it again in the new folder.

## Lahai-Roi camera demo

Download [sample/Lahai-Roi.html](./sample/Lahai-Roi.html) and open it offline in Chrome or Edge. Click or press `Enter` to travel through the rocks toward the lake. Press `R` to return to the opening shot. In the close view, scroll to zoom or click the water to make ripples.

This early interactive prototype is optional. The desktop app uses a fixed camera and runs independently.

## Build from source

Use Node.js 24.2+, PowerShell 7, and .NET Framework 4.8 on Windows x64. The first build downloads the WebView2 SDK from NuGet. Scene tests use a local Chrome installation. Set `CHROME` to override its path.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd test
pwsh -File desktop/build.ps1 -Test
```

The build writes the app to `outputs/WuwaLogin/` and the portable package to `outputs/WuwaLogin-win-x64.zip`. The `-Test` switch runs desktop tests with an isolated profile and two simulated displays.

[Rendering notes (Chinese)](./docs/rendering.md) · [Third-party licenses](./LICENSES.txt) · [Report an issue](https://github.com/Xarmian10/Wuthering-wave-login-desktop/issues)

WuWaLogin is an unofficial fan project. It runs independently of the game.
