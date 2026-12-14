# Wuthering Wave Login Desktop / 鸣潮登录界面壁纸

![Windows x64](https://img.shields.io/badge/Windows_10_%2F_11-x64-0078D4?style=flat-square) ![WebView2](https://img.shields.io/badge/WebView2-WebGL_2-137D72?style=flat-square) [![版本](https://img.shields.io/badge/版本-1.4.0-525866?style=flat-square)](https://github.com/Xarmian10/Wuthering-wave-login-desktop/releases/download/v1.4.0/WuwaLogin-win-x64.zip)

**简体中文** · [English](./README.en.md)

WuWaLogin 是一款以《鸣潮》登录画面为灵感的 Windows 动态壁纸。看黎娜西塔的潮水漫过雪岸、拉海洛的碎星划过山谷，或让玄方的灯光随昼夜变化。三个场景都在本机实时渲染，支持单屏和多屏。

**[下载 Windows x64 便携包](https://github.com/Xarmian10/Wuthering-wave-login-desktop/releases/download/v1.4.0/WuwaLogin-win-x64.zip)** · [发行记录](https://github.com/Xarmian10/Wuthering-wave-login-desktop/releases) · [拉海洛镜头示例](#拉海洛镜头示例)

[![黎娜西塔的漩涡与潮汐](./previews/rinascita.jpg)](./outputs/Rinascita.mp4) | [![拉海洛的星环与雪山](./previews/night.jpg)](./outputs/Lahai-Roi.mp4) | [![玄方的倒悬方阵](./previews/xuanfang.jpg)](./outputs/Xuanfang.mp4)
:---: | :---: | :---:
[黎娜西塔](./outputs/Rinascita-lighting.jpg) | [拉海洛](./outputs/comparison.jpg) | [玄方](./outputs/Xuanfang-lighting.jpg)

点击图片观看动态演示，点击场景名查看四个时段。

## 快速开始

1. 下载便携包，完整解压到一个固定目录。升级时先从托盘退出旧版。
2. 运行 `WuwaLogin.exe`，选择场景、光照时段和显示位置。
3. 点击「应用」。双击托盘中的「鳴」字图标重新打开设置，右键可停止壁纸或退出。

> [!NOTE]
> 需要 Windows 10 22H2 或 Windows 11 x64、.NET Framework 4.8 和 [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。场景和材质已内置，请保留同目录的三个 DLL。WebGL 2 不可用时，程序会用静帧呈现昼夜变化。

## 调整壁纸

- **场景**　黎娜西塔可调漩涡转速、潮汐周期和浪型。拉海洛可调整网格波峰、亮度和传播速度。玄方的建筑、天幕和水面随光照同步变化。
- **光照**　每个场景独立记忆固定时段、深圳时间或循环播放。默认按 UTC+8 的 06:35、08:00、17:30、18:05 切换晨光、白天、黄昏和夜晚。
- **显示**　可选 24、30、60 FPS，默认 30 FPS。1080p、1440p 和 4K 是每块屏幕的渲染上限。选择「全部屏幕」后，程序会跟随显示器接入和断开。
- **快捷键**　在预览窗口按 `S` 打开设置，`Esc` 关闭设置，空格暂停或继续。`1`–`4` 选择时段，`0` 恢复自动切换，`5` 循环播放。

## 资源与设置

普通窗口覆盖某块屏幕的整个工作区时，该屏停止绘制，其他屏幕继续播放。锁屏和息屏时所有屏幕停绘。桌面重新露出时，动画按当前时间继续，手动暂停仍然有效。透明悬浮窗会被跳过。

程序按需读取素材，切换场景时释放旧场景的专属资源。可见画面保留原始材质、实时倒影和用户选择的帧率。设置保存在 `%LOCALAPPDATA%\WuwaLogin\WebView2`。开机自启默认关闭，移动程序目录前请先关闭自启，在新目录重新开启。

## 拉海洛镜头示例

下载 [sample/Lahai-Roi.html](./sample/Lahai-Roi.html)，用 Chrome 或 Edge 离线打开。点击画面或按 `Enter`，镜头会穿过岩缝并在湖心停下。按 `R` 回到开场，滚轮调整近景距离，点击水面激起涟漪。

这是早期的交互原型。桌面版使用固定镜头，可独立运行。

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

本项目为非官方爱好者作品，运行时无需安装游戏。
