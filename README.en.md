# WuWaLogin

![Windows x64](https://img.shields.io/badge/Windows-x64-0078D4?style=flat-square) [![Native](https://img.shields.io/badge/Diligent_D3D11-2.0.5-137D72?style=flat-square)](./native/README.md)

[简体中文](./README.md) · **English**

WuWaLogin brings three landscapes inspired by the *Wuthering Waves* login screens to your Windows desktop. They share a [valley model](./src/terrain/valley.glb) and use distinct skies, materials and lighting. Choose one or more displays, rotate scenes daily and schedule lighting in Beijing time (UTC+8).

**[Download 2.0.5 native · Windows x64](https://github.com/Xarmian10/Wuthering-wave-login-desktop/releases/download/v2.0.5/WuwaLogin-win-x64.zip)** · [Download from main](https://github.com/Xarmian10/Wuthering-wave-login-desktop/raw/refs/heads/main/outputs/WuwaLogin-win-x64.zip) · [Download 1.4.9 classic](https://github.com/Xarmian10/Wuthering-wave-login-desktop/releases/download/v1.4.9/WuwaLogin-win-x64.zip) · [Releases](https://github.com/Xarmian10/Wuthering-wave-login-desktop/releases)

| Rinascita · Night | Lahai-Roi · Day | Xuanfang · Day |
| :---: | :---: | :---: |
| [![Aurora and reflections](./previews/v2.0.5/rinascita.jpg)](./previews/v2.0.5/rinascita.jpg) | [![Fragments and snowbanks](./previews/v2.0.5/lahai-roi.jpg)](./previews/v2.0.5/lahai-roi.jpg) | [![Suspended columns](./previews/v2.0.5/xuanfang.jpg)](./previews/v2.0.5/xuanfang.jpg) |

These frames come from 2.0.5. Click any image for the 1920 × 1080 capture.

## Choosing between 1.4.x and 2.0.x

Start with **2.0.5** for everyday use, integrated graphics or multiple displays. Choose **1.4.9** if you prefer the original shoreline foam, moving debris or column lighting rhythm. Keep each version in its own folder and exit the running version from the tray before switching.

The comparison uses 1.4.9 and 2.0.5. Both use a fixed camera. The main difference is how much of the scene they redraw every frame.

| Feature | 1.4.x · Classic | 2.0.x · Native |
| --- | --- | --- |
| Windows integration and rendering | C#, .NET Framework 4.8 and WinForms. WebView2 runs Three.js with WebGL 2 and GLSL throughout playback. | C++20, Win32 and Diligent Engine 2.5.6 with Direct3D 11 and HLSL. WebView2 hosts the familiar settings panel and closes on Apply. |
| Terrain, lighting and reflections | Draws terrain meshes, blends baked light and uses a mirrored camera to redraw the scene reflected in the water. | The original scenes produce 14 sets of 4K backgrounds and corresponding reflections at build time. The app blends lighting and computes water reflections, refraction and ripples live. Water and terrain masks stay at 1080p even at the 4K setting. |
| Rinascita | Renders the vortex, stardust, two aurora curtains, tides and shoreline foam in real time. | Since 2.0.3 the original sky meshes animate in both the sky and its lake reflection. Foam shapes and decay are approximated. |
| Lahai-Roi | Draws the sky, moving fragments and meteors live. | Distant debris stays fixed in the background. Two meteors cross the sky on 18- and 27-second cycles. Grid waves remain adjustable. |
| Xuanfang | Draws individual columns with baked glass refraction and internal reflections. Six lighting looks share four schedule anchors. | Column appearance blends with the background. Water and lights animate live with a different lighting rhythm. All six lighting periods have adjustable start times. |
| Multiple displays | Each display renders separately and pauses when covered. Still images blend when WebGL 2 is unavailable. | Displays share a device and textures with independent output. Drawing stops when covered and drops to 8 FPS at up to 10% visibility. Display numbers follow Windows. |

Version 2.0.4 aligned Xuanfang’s shore and slope materials, removed daytime sparkles and fixed wallpaper windows hidden behind the Windows background. Version 2.0.5 applies the same material approach to Rinascita and Lahai-Roi. Sunlight, occlusion and moisture still affect surface color. Compare four lighting periods in [Rinascita](./previews/v2.0.5/Rinascita-Compare.jpg) and [Lahai-Roi](./previews/v2.0.5/Lahai-Roi-Compare.jpg), with 2.0.4 on the left and 2.0.5 on the right.

### Measured resource use

Each cell shows **1.4.9 → 2.0.3**, averaged over two runs on Intel Arc integrated graphics. One 2560 × 1440 display, 1920 × 1080 internal resolution, night, default effects, 30 FPS target and settings closed. Visual output differs between engines. These figures apply to the tested builds and hardware. A matching 2.0.5 run is pending.

| Scene | Total CPU share | GPU 3D busy | Private commit MiB | Shared GPU memory MiB |
| --- | ---: | ---: | ---: | ---: |
| Rinascita | 0.527% → 0.084% | 34.77% → 13.91% | 815.1 → 114.4 | 586.4 → 96.6 |
| Lahai-Roi | 0.577% → 0.037% | 39.14% → 7.40% | 840.1 → 119.7 | 590.1 → 101.2 |
| Xuanfang | 0.545% → 0.070% | 29.36% → 6.82% | 837.6 → 118.9 | 632.1 → 101.2 |

[Method, measured FPS and working sets](./outputs/Benchmark-1.4.9-2.0.2-2.0.3/report.md) · [bgfx and Diligent prototypes](./prototypes/xuanfang/RESULTS.md) · [Native implementation](./native/README.md)

## 1.4.x video demos

[![Rinascita’s vortex and tides](./previews/rinascita.jpg)](./outputs/Rinascita.mp4) | [![Lahai-Roi’s ring above the snowfields](./previews/night.jpg)](./outputs/Lahai-Roi.mp4) | [![Xuanfang’s suspended towers](./previews/xuanfang.jpg)](./outputs/Xuanfang-Crystal.mp4)
:---: | :---: | :---:
[Rinascita](./outputs/Rinascita-lighting.jpg) | [Lahai-Roi](./outputs/Lahai-Roi-lighting.jpg) | [Xuanfang](./outputs/Xuanfang-Crystal-Six.jpg)

Select an image to watch a clip or a scene name to compare lighting. Xuanfang adds two selectable transitions, first light (破晓) and blue hour (暮蓝), to the four daily periods. [Compare glass refraction and distant columns](./outputs/Xuanfang-Crystal.jpg).

## Get started

1. Extract the entire ZIP into a permanent folder. When upgrading, exit the previous version from the system tray first.
2. Run `WuwaLogin.exe`. Choose a scene (壁纸场景), lighting mode (光照时段), and display (显示位置).
3. Select **Apply** (应用). Double-click the **鳴** icon in the system tray to reopen settings. Right-click to stop the wallpaper or exit.

> [!NOTE]
> Both editions target Windows 10 22H2 or Windows 11 x64 and use the [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) for settings. 2.0.x requires Direct3D 11. Keep `assets` and `GraphicsEngineD3D11.dll` next to the executable. 1.4.x requires .NET Framework 4.8 and its three bundled DLLs.

Settings are separate. 2.0.x uses `%LOCALAPPDATA%\WuwaLogin\Native2\settings.ini` and 1.4.x uses `%LOCALAPPDATA%\WuwaLogin\WebView2`. Select your scene and display on first launch. Both share the Windows startup entry. Enable it and apply settings in the edition you want to start at sign-in. See the [user guide](./native/使用说明.txt).

## Customize your wallpaper

- **Scenes** — Adjust vortex speed, tide period, and wave patterns in Rinascita. Tune the grid crest, brightness, and speed in Lahai-Roi. In Xuanfang, lighting changes across the buildings, sky, and lake together.
- **Daily rotation** — In v1.4.7 and later, select 每日轮换 beside the scene menu to keep today's scene and switch at midnight Beijing time (UTC+8). The order is Rinascita → Lahai-Roi → Xuanfang → Rinascita. Choosing a scene manually resets today's starting point. Turning rotation off keeps the current scene.
- **Lighting** — Each scene remembers its own fixed period, daily schedule (真实日照时间), or continuous cycle. The default schedule starts dawn at 06:35, day at 08:00, dusk at 17:30, and night at 18:05 (UTC+8).
- **Displays** — Choose 24, 30, or 60 FPS. The default is 30 FPS. Each display has a rendering cap of 1080p, 1440p, or 4K. All displays (全部屏幕) follows monitors as they connect and disconnect.
- **Xuanfang schedule** — 2.0.x adds first light at 06:15 and blue hour at 17:50. All six starts are adjustable.
- **Shortcuts** — Press `S` for settings and Space to pause or resume in the preview. In 2.0.x, press `F` for full screen. In 1.4.x, use `1`–`4` for fixed lighting, `0` for the schedule and `5` to cycle.
- **Resource use** — Start with one display at 1080p and 30 FPS. Lower the frame rate to reduce GPU load, or reduce display count or resolution to save GPU memory. Scene resources stay loaded while drawing is suspended.

## Lahai-Roi camera demo

Download [sample/Lahai-Roi.html](./sample/Lahai-Roi.html) and open it offline in Chrome or Edge. Click or press `Enter` to travel through the rocks toward the lake. Press `R` to return to the opening shot. In the close view, scroll to zoom or click the water to make ripples.

This early interactive prototype is optional. The desktop app uses a fixed camera and runs independently.

## Technology stack

Blender and Unreal Engine are scene authoring tools. The repository includes meshes and baked textures. Both portable editions and builds from the existing assets work without either editor.

| Stage | Tools | Role |
| --- | --- | --- |
| Modeling | [Blender, Python, NumPy](./tools/blender/) | Build a continuous shore and lakebed, model debris, aurora curtains and columns, unwrap UVs and export GLB meshes. |
| Materials and lighting | [Unreal Engine 5.9, HLSL](./Unreal/Valley/README.md) | Preview three levels, capture terrain lighting at four times of day and bake glass refraction and internal reflections for each of Xuanfang’s 304 suspended columns. |
| Editor automation | [Unreal MCP, Python, Node.js](./Unreal/Valley/Tools/mcp.mjs) | Import assets, build material graphs, capture reflections and render 4K previews through a local MCP server. |
| 2.0.x native rendering | [C++20, Win32, Diligent, D3D11, HLSL](./native/) | Bake fixed-camera layers at build time and draw animated sky effects and water with per-display scheduling. |
| 1.4.x rendering | [Three.js, WebGL 2, GLSL](./src/main.js) | Blend lighting, compute column occlusion, snow highlights, tides and water refraction, and render reflections with a mirrored camera. |
| 1.4.x desktop integration | [C#, .NET Framework 4.8, WinForms, WebView2](./desktop/) | Host the wallpaper on Windows, manage monitors and tray controls, pause covered displays and handle launch at sign-in. |
| Build and previews | [Node.js, esbuild](./build.mjs), PowerShell, FFmpeg | Bundle desktop resources and generate preview images and videos. |

[UE project and baking guide](./Unreal/Valley/README.md) · [Shore comparison](./outputs/Snow-scenes.jpg) · [15-second preview](./outputs/Snow-wallpaper.mp4)

## Build from source

### 2.0.x

Use Windows x64, VS 2022 Community with C++ tools, Windows SDK, PowerShell 7, Node.js 24.2+, Python 3 and Chrome with WebGL 2. See the [build guide](./native/README.md).

```powershell
npm.cmd ci
pwsh -NoProfile -File native/build.ps1 -Bake -Test
npm.cmd run package:native
```

The native app goes to `outputs/WuwaLogin-2.0.5/`. Packaging updates `outputs/WuwaLogin-win-x64.zip` in the repository.

### 1.4.x

Use Node.js 24.2+, PowerShell 7, and .NET Framework 4.8 on Windows x64. The first build downloads the WebView2 SDK from NuGet. Scene tests use a local Chrome installation. Set `CHROME` to override its path.

```powershell
npm.cmd ci
npm.cmd test
pwsh -File desktop/build.ps1 -Test
```

The build writes the app to `outputs/WuwaLogin/` and the portable package to `outputs/WuwaLogin-1.4.x-win-x64.zip`. The `-Test` switch runs desktop tests with an isolated profile and two simulated displays.

[Rendering notes (Chinese)](./docs/rendering.md) · [Third-party licenses](./LICENSES.txt) · [Report an issue](https://github.com/Xarmian10/Wuthering-wave-login-desktop/issues)

## Reference material and feedback

Clearer screenshots and recordings, actual 3D models, and modeling references are welcome through [GitHub Issues](https://github.com/Xarmian10/Wuthering-wave-login-desktop/issues). Please share only material you have permission to distribute. Include the scene, game version, lighting period, resolution, and any relevant timestamps. Hide account IDs, nicknames, phone numbers, and other personal details before uploading.

Suggestions about the visuals, performance, and usability are welcome too. For performance reports, please include your GPU, monitor count, resolution cap, and frame rate.

## Attribution

WuWaLogin is an unofficial fan project inspired by the *Wuthering Waves* login scenes from 广州库洛游戏有限公司. I modeled the scenery and created the procedural materials by studying the in-game visuals. The Rinascita sky texture uses an in-game screenshot. See the [rendering notes](./docs/rendering.md) and [licenses](./LICENSES.txt) for historical asset sources and third-party dependencies.

If you believe any material infringes your rights, please [contact the author](https://github.com/Xarmian10/Wuthering-wave-login-desktop/issues) to request its removal.
