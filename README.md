# Wuthering Wave Login Desktop / 鸣潮登录界面壁纸

![Windows x64](https://img.shields.io/badge/Windows-x64-0078D4?style=flat-square) [![原生版](https://img.shields.io/badge/Diligent_D3D11-2.0.5-137D72?style=flat-square)](./native/README.md)

**简体中文** · [English](./README.en.md)

WuWaLogin 是一款以《鸣潮》登录画面为灵感的 Windows 动态壁纸。三个场景共用[山谷模型](./src/terrain/valley.glb)，各自拥有独立的天空、材质和光照。支持单屏、多屏、每日轮换和按北京时间切换光照。

**[下载 2.0.5 原生版 · Windows x64](https://github.com/Xarmian10/Wuthering-wave-login-desktop/releases/download/v2.0.5/WuwaLogin-win-x64.zip)** · [仓库直链](https://github.com/Xarmian10/Wuthering-wave-login-desktop/raw/refs/heads/main/outputs/WuwaLogin-win-x64.zip) · [下载 1.4.9 经典版](https://github.com/Xarmian10/Wuthering-wave-login-desktop/releases/download/v1.4.9/WuwaLogin-win-x64.zip) · [发行记录](https://github.com/Xarmian10/Wuthering-wave-login-desktop/releases)

| 黎娜西塔 · 夜晚 | 拉海洛 · 白天 | 玄方 · 白天 |
| :---: | :---: | :---: |
| [![夜空与湖面倒影](./previews/v2.0.5/rinascita.jpg)](./previews/v2.0.5/rinascita.jpg) | [![碎星与雪岸](./previews/v2.0.5/lahai-roi.jpg)](./previews/v2.0.5/lahai-roi.jpg) | [![倒悬柱阵与山谷](./previews/v2.0.5/xuanfang.jpg)](./previews/v2.0.5/xuanfang.jpg) |

上图为 2.0.5 实际渲染画面。点击查看 1920 × 1080 大图。

## 1.4.x 和 2.0.x 怎么选

日常常驻桌面、使用核显或多屏时，建议先试 **2.0.5**。如果你更喜欢原版的水边白浪、碎星运动和柱阵灯光节奏，建议保留 **1.4.9**。两个版本可以分目录保存，切换前先从托盘退出正在运行的版本。

下表以 1.4.9 和 2.0.5 为准。两个版本均采用固定镜头，主要区别在于每帧需要重新绘制哪些内容。

| 对比项 | 1.4.x · 经典版 | 2.0.x · 原生版 |
| --- | --- | --- |
| 桌面与渲染 | C#、.NET Framework 4.8、WinForms。WebView2 持续运行 Three.js，通过 WebGL 2 和 GLSL 绘制场景。 | C++20、Win32、Diligent Engine 2.5.6。Direct3D 11 和 HLSL 绘制壁纸。WebView2 复用旧版设置面板，应用后释放。 |
| 地形、光照和倒影 | 运行时绘制山谷网格，混合烘焙光照，镜像相机重绘水面可见的场景。 | 构建时用原场景生成 14 组 4K 背景及对应倒影。运行时混合时段，实时计算水面折射、反射和波纹。4K 档的水域与地形遮罩仍为 1080p。 |
| 黎娜西塔 | 实时绘制漩涡、星尘、双层极光、潮水和岸边白浪。 | 从 2.0.3 起复用原版天空网格，极光和漩涡同步映入湖面。白浪形状和消散过程采用近似算法。 |
| 拉海洛 | 天空、碎星和流星随场景实时绘制。 | 远处碎星随背景固定。两颗流星分别以 18 秒、27 秒为周期划过，网格波浪仍可调整。 |
| 玄方 | 实时绘制柱阵，结合逐柱烘焙的玻璃折射与内部反射。可选六种光照，日照表设四个起点。 | 柱阵外观随背景切换，水面和灯光实时变化，灯光节奏有差异。真实日照支持按顺序配置全部六个起点。 |
| 多屏与节能 | 各屏独立绘制，完全遮挡时停绘。WebGL 2 不可用时切换为静帧混合。 | 各屏共享设备与贴图，独立输出。完全遮挡时停绘，剩余可见面积在 10% 以内时限至 8 FPS。屏幕编号跟随 Windows。 |

2.0.4 统一了玄方的近岸与远坡材质配色，移除白天闪点，并修复壁纸被 Windows 背景层遮住的问题。2.0.5 将同样的配色原则应用到黎娜西塔和拉海洛，保留受光、遮挡和水线湿润造成的明暗差异。查看四时段对比图 [黎娜西塔](./previews/v2.0.5/Rinascita-Compare.jpg) · [拉海洛](./previews/v2.0.5/Lahai-Roi-Compare.jpg)（左为 2.0.4，右为 2.0.5）。

### 同条件性能实测

以下是 **1.4.9 → 2.0.3** 的两轮均值。测试使用 Intel Arc 核显、单屏 2560 × 1440、内部 1920 × 1080、夜晚、默认特效及 30 FPS，设置窗口已关闭。两代渲染效果有差异，数据仅代表所测版本和设备。2.0.5 尚未按这套条件复测。

| 场景 | CPU 全机占比 | GPU 3D 忙碌率 | 私有提交内存 MiB | 共享显存 MiB |
| --- | ---: | ---: | ---: | ---: |
| 黎娜西塔 | 0.527% → 0.084% | 34.77% → 13.91% | 815.1 → 114.4 | 586.4 → 96.6 |
| 拉海洛 | 0.577% → 0.037% | 39.14% → 7.40% | 840.1 → 119.7 | 590.1 → 101.2 |
| 玄方 | 0.545% → 0.070% | 29.36% → 6.82% | 837.6 → 118.9 | 632.1 → 101.2 |

[测试方法、实际帧率和私有工作集](./outputs/Benchmark-1.4.9-2.0.2-2.0.3/report.md) · [bgfx 与 Diligent 原型对照](./prototypes/xuanfang/RESULTS.md) · [原生版技术说明](./native/README.md)

## 1.4.x 动态演示

[![黎娜西塔的漩涡与潮汐](./previews/rinascita.jpg)](./outputs/Rinascita.mp4) | [![拉海洛的星环与雪山](./previews/night.jpg)](./outputs/Lahai-Roi.mp4) | [![玄方的倒悬方阵](./previews/xuanfang.jpg)](./outputs/Xuanfang-Crystal.mp4)
:---: | :---: | :---:
[黎娜西塔](./outputs/Rinascita-lighting.jpg) | [拉海洛](./outputs/Lahai-Roi-lighting.jpg) | [玄方](./outputs/Xuanfang-Crystal-Six.jpg)

点击图片观看动态演示，点击场景名对比光照。玄方在清晨、白天、黄昏和夜晚的基础上增加了破晓、暮蓝两种过渡光照，也可以单独选取。查看[玄方柱底折射与远景对比](./outputs/Xuanfang-Crystal.jpg)。

## 快速开始

1. 下载便携包，完整解压到一个固定目录。升级时先从托盘退出旧版。
2. 运行 `WuwaLogin.exe`，选择场景、光照时段和显示位置。
3. 点击「应用」。双击托盘中的「鳴」字图标重新打开设置，右键可停止壁纸或退出。

> [!NOTE]
> 两版均面向 Windows 10 22H2 或 Windows 11 x64，设置页需要 [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。2.0.x 需要 Direct3D 11，请保留同目录下的 `assets` 和 `GraphicsEngineD3D11.dll`。1.4.x 需要 .NET Framework 4.8 和包内三个 DLL。

两个版本分别保存设置。2.0.x 使用 `%LOCALAPPDATA%\WuwaLogin\Native2\settings.ini`，1.4.x 使用 `%LOCALAPPDATA%\WuwaLogin\WebView2`。首次进入新版时重新选择屏幕和场景。两版共用开机自启项，请在希望随系统启动的版本中勾选并应用。详见[使用说明](./native/使用说明.txt)。

## 调整壁纸

- **场景**　黎娜西塔可调漩涡转速、潮汐周期和浪型。拉海洛可调整网格波峰、亮度和传播速度。玄方的建筑、天幕和水面随光照同步变化。
- **每日轮换**　从 v1.4.7 起，点击场景菜单右侧的「每日轮换」，以当前场景为起点，每天北京时间 00:00 按黎娜西塔 → 拉海洛 → 玄方 → 黎娜西塔的顺序切换。手动选景会更新当天的起点，关闭轮换会保留当前场景。
- **光照**　每个场景独立记忆固定时段、真实日照时间或循环播放。默认按 UTC+8 的 06:35、08:00、17:30、18:05 切换晨光、白天、黄昏和夜晚。
- **显示**　可选 24、30、60 FPS，默认 30 FPS。1080p、1440p 和 4K 是每块屏幕的渲染上限。选择「全部屏幕」后，程序会跟随显示器接入和断开。
- **玄方六时段**　2.0.x 的日照表还包括 06:15 破晓和 17:50 暮蓝，六个起点可独立调整。
- **快捷键**　在预览中按 `S` 打开设置，空格暂停或继续。2.0.x 可按 `F` 切换全屏。1.4.x 可用 `1`–`4` 选择时段，`0` 恢复自动切换，`5` 循环播放。
- **降低开销**　建议从单屏、1080p、30 FPS 开始。降低帧率可减轻 GPU 负载，减少显示器数量或调低分辨率上限可节省显存。遮挡停绘时场景资源仍驻留，以便快速恢复。

## 拉海洛镜头示例

下载 [sample/Lahai-Roi.html](./sample/Lahai-Roi.html)，用 Chrome 或 Edge 离线打开。点击画面或按 `Enter`，镜头会穿过岩缝并在湖心停下。按 `R` 回到开场，滚轮调整近景距离，点击水面激起涟漪。

这是早期的交互原型。桌面版使用固定镜头，可独立运行。

## 技术栈

Blender 和 Unreal Engine 用于制作场景。仓库提供模型和烘焙贴图，运行便携包或使用现有素材构建桌面版时都无需安装这两款编辑器。

| 环节 | 技术 | 用途 |
| --- | --- | --- |
| 场景建模 | [Blender、Python、NumPy](./tools/blender/) | 生成连续的雪岸与湖床，制作陨石、极光帘和倒悬柱阵，展开 UV 并导出 GLB。 |
| 材质与光照 | [Unreal Engine 5.9、HLSL](./Unreal/Valley/README.md) | 在三个关卡中预览材质，采集四个时段的地形光照。玄方按 304 根悬柱各自的几何形状烘焙玻璃折射和内部反射。 |
| 编辑器自动化 | [Unreal MCP、Python、Node.js](./Unreal/Valley/Tools/mcp.mjs) | 通过本机 MCP 服务导入网格和贴图、生成材质节点、采集倒影并输出 4K 预览。 |
| 2.0.x 原生渲染 | [C++20、Win32、Diligent、D3D11、HLSL](./native/) | 生成固定镜头素材，再由原生程序绘制动态天空、水面和特效，按屏幕调度。 |
| 1.4.x 实时渲染 | [Three.js、WebGL 2、GLSL](./src/main.js) | 混合烘焙光照，计算柱群遮挡、雪面反光、潮汐和湖水折射，用镜像相机绘制倒影。 |
| 1.4.x 桌面集成 | [C#、.NET Framework 4.8、WinForms、WebView2](./desktop/) | 将壁纸挂载到 Windows 桌面，管理托盘、多屏显示、遮挡停绘和登录自启。 |
| 构建与预览 | [Node.js、esbuild](./build.mjs)、PowerShell、FFmpeg | 打包前端与桌面资源，生成预览图和演示视频。 |

[UE 工程与烘焙步骤](./Unreal/Valley/README.md) · [雪岸光照对比](./outputs/Snow-scenes.jpg) · [15 秒演示](./outputs/Snow-wallpaper.mp4)

## 从源码构建

### 2.0.x

使用 Windows x64、VS 2022 Community 的 C++ 工具、Windows SDK、PowerShell 7、Node.js 24.2+、Python 3 和支持 WebGL 2 的 Chrome。详见[构建与测试](./native/README.md)。

```powershell
npm.cmd ci
pwsh -NoProfile -File native/build.ps1 -Bake -Test
npm.cmd run package:native
```

原生版输出至 `outputs/WuwaLogin-2.0.5/`，打包命令更新仓库便携包 `outputs/WuwaLogin-win-x64.zip`。

### 1.4.x

在 Windows x64 上安装 Node.js 24.2+、PowerShell 7 和 .NET Framework 4.8。首次构建会从 NuGet 获取 WebView2 SDK。场景测试使用本机 Chrome，可通过 `CHROME` 指定路径。

```powershell
npm.cmd ci
npm.cmd test
pwsh -File desktop/build.ps1 -Test
```

桌面程序输出至 `outputs/WuwaLogin/`，便携包输出至 `outputs/WuwaLogin-1.4.x-win-x64.zip`。`-Test` 使用独立配置和模拟双屏测试桌面程序。

[渲染与场景笔记](./docs/rendering.md) · [依赖许可](./LICENSES.txt) · [反馈问题](https://github.com/Xarmian10/Wuthering-wave-login-desktop/issues)

## 素材征集与反馈

欢迎在 [GitHub Issues](https://github.com/Xarmian10/Wuthering-wave-login-desktop/issues) 提供更清晰的实机原图、视频，以及你有权分享的真实三维模型或建模资料。请尽量注明场景、游戏版本、光照时段和分辨率。视频可以标出关键时间点，方便对照动效。上传前请遮盖 UID、昵称、手机号等个人信息。

也欢迎提出画面、性能和使用体验方面的建议。反馈性能问题时，附上显卡型号、屏幕数量、渲染分辨率和帧率设置会很有帮助。

## 作品声明

本项目为非官方爱好者作品，素材参考原型来自广州库洛游戏有限公司的《鸣潮》。壁纸中的场景建模与程序化材质均为本人参照实机画面效仿实现。黎娜西塔的天空纹理使用了实机截图，第三方依赖及历史素材来源见[渲染与场景笔记](./docs/rendering.md)和[依赖许可](./LICENSES.txt)。

如有涉嫌侵权的内容，请通过 [GitHub Issues](https://github.com/Xarmian10/Wuthering-wave-login-desktop/issues) 联系作者删除。
