# Wuthering Wave Login Desktop / 鸣潮登录界面壁纸

![Windows x64](https://img.shields.io/badge/Windows_10_%2F_11-x64-0078D4?style=flat-square) ![WebView2](https://img.shields.io/badge/WebView2-WebGL_2-137D72?style=flat-square) [![版本](https://img.shields.io/badge/版本-1.4.6-525866?style=flat-square)](https://github.com/Xarmian10/Wuthering-wave-login-desktop/releases/download/v1.4.6/WuwaLogin-win-x64.zip)

**简体中文** · [English](./README.en.md)

WuWaLogin 是一款以《鸣潮》登录画面为灵感的 Windows 动态壁纸。看黎娜西塔的潮水漫过雪岸、拉海洛的碎星划过山谷，或让玄方的灯光随昼夜变化。三个场景都在本机实时渲染，支持单屏和多屏。

**[下载 Windows x64 便携包](https://github.com/Xarmian10/Wuthering-wave-login-desktop/releases/download/v1.4.6/WuwaLogin-win-x64.zip)** · [发行记录](https://github.com/Xarmian10/Wuthering-wave-login-desktop/releases) · [拉海洛镜头示例](#拉海洛镜头示例)

[![黎娜西塔的漩涡与潮汐](./previews/rinascita.jpg)](./outputs/Rinascita.mp4) | [![拉海洛的星环与雪山](./previews/night.jpg)](./outputs/Lahai-Roi.mp4) | [![玄方的倒悬方阵](./previews/xuanfang.jpg)](./outputs/Xuanfang.mp4)
:---: | :---: | :---:
[黎娜西塔](./outputs/Rinascita-lighting.jpg) | [拉海洛](./outputs/Lahai-Roi-lighting.jpg) | [玄方](./outputs/Xuanfang-lighting.jpg)

点击图片观看动态演示，点击场景名查看四个时段。玄方另有[清晨 12 秒实速演示](./outputs/Xuanfang-dawn.mp4)和[清晨优化前后对比](./outputs/Xuanfang-dawn-comparison.jpg)（上旧下新）。

## 快速开始

1. 下载便携包，完整解压到一个固定目录。升级时先从托盘退出旧版。
2. 运行 `WuwaLogin.exe`，选择场景、光照时段和显示位置。
3. 点击「应用」。双击托盘中的「鳴」字图标重新打开设置，右键可停止壁纸或退出。

> [!NOTE]
> 需要 Windows 10 22H2 或 Windows 11 x64、.NET Framework 4.8 和 [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。场景和材质已内置，请保留同目录的三个 DLL。WebGL 2 不可用时，程序会用静帧呈现昼夜变化。

## 调整壁纸

- **场景**　黎娜西塔可调漩涡转速、潮汐周期和浪型。拉海洛可调整网格波峰、亮度和传播速度。玄方的建筑、天幕和水面随光照同步变化。
- **光照**　每个场景独立记忆固定时段、真实日照时间或循环播放。默认按 UTC+8 的 06:35、08:00、17:30、18:05 切换晨光、白天、黄昏和夜晚。
- **显示**　可选 24、30、60 FPS，默认 30 FPS。1080p、1440p 和 4K 是每块屏幕的渲染上限。选择「全部屏幕」后，程序会跟随显示器接入和断开。
- **快捷键**　在预览窗口按 `S` 打开设置，`Esc` 关闭设置，空格暂停或继续。`1`–`4` 选择时段，`0` 恢复自动切换，`5` 循环播放。

## 内存、显存与性能

> [!IMPORTANT]
> 动态壁纸会持续占用一定的系统内存和显存。WebView2、地形网格、高清贴图和渲染缓冲区都会占用资源。每块屏幕独立绘制，4K 和多屏模式的开销更高。集成显卡或内存紧张时，建议先选**单屏、1080p、30 FPS**。

| 运行状态 | 程序如何控制开销 |
| --- | --- |
| 桌面可见 | 每屏按实际像素和分辨率上限缩放，按所选帧率绘制。湖面倒影使用较小的画布，16∶9 时最高为 1280 × 720。玄方和拉海洛只绘制水面会采样的区域。 |
| 桌面被遮挡 | 普通窗口盖满某屏工作区时，该屏停绘，其他可见屏幕继续播放。透明悬浮窗会被跳过。锁屏、息屏或系统休眠时全部停绘。 |
| 桌面重新露出 | 画面按当前时间继续，手动暂停状态保留。停绘期间场景资源仍驻留，主要节省 GPU 绘制开销。 |
| 加载或切换场景 | 按需读取内置素材，三个场景复用地形和雪岩贴图。切换时释放上一场景的天空网格和专用材质。后备模式只保留当前参与光照混合的静帧。 |

想降低显存占用，优先减少运行屏幕数量或调低分辨率上限。想降低 GPU 负载，可以把帧率调到 24 FPS。分辨率上限控制画布大小，原始地形贴图保持原有精度。

设置保存在 `%LOCALAPPDATA%\WuwaLogin\WebView2`。开机自启默认关闭，移动程序目录前请先关闭自启，在新目录重新开启。

## 拉海洛镜头示例

下载 [sample/Lahai-Roi.html](./sample/Lahai-Roi.html)，用 Chrome 或 Edge 离线打开。点击画面或按 `Enter`，镜头会穿过岩缝并在湖心停下。按 `R` 回到开场，滚轮调整近景距离，点击水面激起涟漪。

这是早期的交互原型。桌面版使用固定镜头，可独立运行。

## 技术栈

- **Blender + Python / NumPy** 离线生成山体和湖岸网格、展开 UV、烘焙积雪与岩层细节，导出 GLB 模型和贴图。运行壁纸只需便携包和上述系统环境。
- **Three.js + WebGL 2 / GLSL** 负责实时渲染。着色器计算昼夜光照、星云、柱底透光、雪面反光和水波，镜像相机生成湖面倒影。
- **C# + .NET Framework 4.8 / WinForms + WebView2** 负责桌面挂载、托盘、显示器管理、可见性检测和登录自启。Node.js 与 esbuild 用于构建前端。

## 从源码构建

在 Windows x64 上安装 Node.js 24.2+、PowerShell 7 和 .NET Framework 4.8。首次构建会从 NuGet 获取 WebView2 SDK。场景测试使用本机 Chrome，可通过 `CHROME` 指定路径。

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd test
pwsh -File desktop/build.ps1 -Test
```

桌面程序输出至 `outputs/WuwaLogin/`，便携包输出至 `outputs/WuwaLogin-win-x64.zip`。`-Test` 使用独立配置和模拟双屏测试桌面程序。

[渲染与场景笔记](./docs/rendering.md) · [依赖许可](./LICENSES.txt) · [反馈问题](https://github.com/Xarmian10/Wuthering-wave-login-desktop/issues)

## 素材征集与反馈

欢迎在 [GitHub Issues](https://github.com/Xarmian10/Wuthering-wave-login-desktop/issues) 提供更清晰的实机原图、视频，以及你有权分享的真实三维模型或建模资料。请尽量注明场景、游戏版本、光照时段和分辨率。视频可以标出关键时间点，方便对照动效。上传前请遮盖 UID、昵称、手机号等个人信息。

也欢迎提出画面、性能和使用体验方面的建议。反馈性能问题时，附上显卡型号、屏幕数量、渲染分辨率和帧率设置会很有帮助。

## 作品声明

本项目为非官方爱好者作品，素材参考原型来自广州库洛游戏有限公司的《鸣潮》。壁纸中的场景建模与程序化材质均为本人参照实机画面效仿实现。黎娜西塔的天空纹理使用了实机截图，第三方依赖及历史素材来源见[渲染与场景笔记](./docs/rendering.md)和[依赖许可](./LICENSES.txt)。

如有涉嫌侵权的内容，请通过 [GitHub Issues](https://github.com/Xarmian10/Wuthering-wave-login-desktop/issues) 联系作者删除。
