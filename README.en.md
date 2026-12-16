# WuWaLogin

![Windows x64](https://img.shields.io/badge/Windows_10_%2F_11-x64-0078D4?style=flat-square) ![WebView2](https://img.shields.io/badge/WebView2-WebGL_2-137D72?style=flat-square) [![Repository build](https://img.shields.io/badge/repository_build-1.4.9-525866?style=flat-square)](./outputs/WuwaLogin-win-x64.zip)

[简体中文](./README.md) · **English**

WuWaLogin brings three landscapes inspired by the *Wuthering Waves* login screens to your Windows desktop. Watch the tide roll across Rinascita’s snowy shores, follow the fragments above Lahai-Roi, or see the lights of Xuanfang change at dusk. Each scene renders locally in real time on one or more monitors.

**[Download the portable Windows x64 build from main](https://github.com/Xarmian10/Wuthering-wave-login-desktop/raw/refs/heads/main/outputs/WuwaLogin-win-x64.zip)** · [Releases](https://github.com/Xarmian10/Wuthering-wave-login-desktop/releases) · [Technology stack](#technology-stack) · [Camera demo](#lahai-roi-camera-demo)

[![Rinascita’s vortex and tides](./previews/rinascita.jpg)](./outputs/Rinascita.mp4) | [![Lahai-Roi’s ring above the snowfields](./previews/night.jpg)](./outputs/Lahai-Roi.mp4) | [![Xuanfang’s suspended towers](./previews/xuanfang.jpg)](./outputs/Xuanfang-Crystal.mp4)
:---: | :---: | :---:
[Rinascita](./outputs/Rinascita-lighting.jpg) | [Lahai-Roi](./outputs/Lahai-Roi-lighting.jpg) | [Xuanfang](./outputs/Xuanfang-Crystal-Six.jpg)

Select an image to watch a clip or a scene name to compare lighting. Xuanfang adds two selectable transitions, first light (破晓) and blue hour (暮蓝), to the four daily periods. [Compare glass refraction and distant columns](./outputs/Xuanfang-Crystal.jpg).

## Get started

1. Extract the entire ZIP into a permanent folder. When upgrading, exit the previous version from the system tray first.
2. Run `WuwaLogin.exe`. Choose a scene (壁纸场景), lighting mode (光照时段), and display (显示位置).
3. Select **Apply** (应用). Double-click the **鳴** icon in the system tray to reopen settings. Right-click to stop the wallpaper or exit.

> [!NOTE]
> Requires Windows 10 22H2 or Windows 11 x64, .NET Framework 4.8, and the [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). The executable includes the scenes and textures. Keep the three DLLs beside it. When WebGL 2 is unavailable, the app blends still images to follow the lighting cycle.

## Customize your wallpaper

- **Scenes** — Adjust vortex speed, tide period, and wave patterns in Rinascita. Tune the grid crest, brightness, and speed in Lahai-Roi. In Xuanfang, lighting changes across the buildings, sky, and lake together.
- **Daily rotation** — In v1.4.7 and later, select 每日轮换 beside the scene menu to keep today's scene and switch at midnight Beijing time (UTC+8). The order is Rinascita → Lahai-Roi → Xuanfang → Rinascita. Choosing a scene manually resets today's starting point. Turning rotation off keeps the current scene.
- **Lighting** — Each scene remembers its own fixed period, daily schedule (真实日照时间), or continuous cycle. The default schedule starts dawn at 06:35, day at 08:00, dusk at 17:30, and night at 18:05 (UTC+8).
- **Displays** — Choose 24, 30, or 60 FPS. The default is 30 FPS. Each display has a rendering cap of 1080p, 1440p, or 4K. All displays (全部屏幕) follows monitors as they connect and disconnect.
- **Shortcuts** — In the preview, press `S` for settings, `Esc` to close them, and Space to pause or resume. Use `1`–`4` for fixed lighting, `0` for the schedule, and `5` to cycle.

## Memory and GPU use

> [!IMPORTANT]
> The wallpaper uses system memory and video memory while running. WebView2, terrain meshes, high-resolution textures, and render buffers all contribute. Each monitor renders independently, so 4K and multiple displays increase resource use. On integrated graphics or a system with limited memory, start with **one display at 1080p and 30 FPS**.

| State | How WuWaLogin manages resources |
| --- | --- |
| Visible desktop | Each monitor uses its physical resolution up to the selected pixel budget and frame rate. Lake reflections use a smaller buffer, up to 1280 × 720 at 16∶9. Xuanfang and Lahai-Roi draw only the region sampled by the water. |
| Covered desktop | Ordinary windows covering a monitor’s entire work area suspend drawing on that monitor. Visible monitors keep playing. Transparent overlays are ignored. Locking Windows, turning off the display, or suspending the system pauses drawing on all monitors. |
| Returning to the desktop | Playback resumes at the current time. Manual pauses persist. Scene resources remain in memory while drawing is suspended, so the main saving is GPU work. |
| Loading or switching scenes | The app loads embedded assets on demand. Scenes reuse the terrain and its textures. Switching releases the previous sky geometry and scene materials. The fallback keeps only the stills contributing to the current lighting blend. |

Use fewer monitors or lower the resolution cap to reduce video memory use. Choose 24 FPS to reduce GPU work. The resolution cap scales the canvas and preserves the original terrain textures.

Settings live in `%LOCALAPPDATA%\WuwaLogin\WebView2`. Launch at sign-in is off by default. If enabled, turn it off before moving the app and enable it again in the new folder.

## Lahai-Roi camera demo

Download [sample/Lahai-Roi.html](./sample/Lahai-Roi.html) and open it offline in Chrome or Edge. Click or press `Enter` to travel through the rocks toward the lake. Press `R` to return to the opening shot. In the close view, scroll to zoom or click the water to make ripples.

This early interactive prototype is optional. The desktop app uses a fixed camera and runs independently.

## Technology stack

Blender and Unreal Engine are scene authoring tools. The bundled meshes and baked textures let you run the wallpaper or build the desktop app from source without installing either editor.

| Stage | Tools | Role |
| --- | --- | --- |
| Modeling | [Blender, Python, NumPy](./tools/blender/) | Build a continuous shore and lakebed, model debris, aurora curtains and columns, unwrap UVs and export GLB meshes. |
| Materials and lighting | [Unreal Engine 5.9, HLSL](./Unreal/Valley/README.md) | Preview three levels, capture terrain lighting at four times of day and bake glass refraction and internal reflections for each of Xuanfang’s 304 suspended columns. |
| Editor automation | [Unreal MCP, Python, Node.js](./Unreal/Valley/Tools/mcp.mjs) | Import assets, build material graphs, capture reflections and render 4K previews through a local MCP server. |
| Real-time rendering | [Three.js, WebGL 2, GLSL](./src/main.js) | Blend lighting, compute column occlusion, snow highlights, tides and water refraction, and render reflections with a mirrored camera. |
| Desktop integration | [C#, .NET Framework 4.8, WinForms, WebView2](./desktop/) | Host the wallpaper on Windows, manage monitors and tray controls, pause covered displays and handle launch at sign-in. |
| Build and previews | [Node.js, esbuild](./build.mjs), PowerShell, FFmpeg | Bundle desktop resources and generate preview images and videos. |

[UE project and baking guide](./Unreal/Valley/README.md) · [Shore comparison](./outputs/Snow-scenes.jpg) · [15-second preview](./outputs/Snow-wallpaper.mp4)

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

## Reference material and feedback

Clearer screenshots and recordings, actual 3D models, and modeling references are welcome through [GitHub Issues](https://github.com/Xarmian10/Wuthering-wave-login-desktop/issues). Please share only material you have permission to distribute. Include the scene, game version, lighting period, resolution, and any relevant timestamps. Hide account IDs, nicknames, phone numbers, and other personal details before uploading.

Suggestions about the visuals, performance, and usability are welcome too. For performance reports, please include your GPU, monitor count, resolution cap, and frame rate.

## Attribution

WuWaLogin is an unofficial fan project inspired by the *Wuthering Waves* login scenes from 广州库洛游戏有限公司. I modeled the scenery and created the procedural materials by studying the in-game visuals. The Rinascita sky texture uses an in-game screenshot. See the [rendering notes](./docs/rendering.md) and [licenses](./LICENSES.txt) for historical asset sources and third-party dependencies.

If you believe any material infringes your rights, please [contact the author](https://github.com/Xarmian10/Wuthering-wave-login-desktop/issues) to request its removal.
