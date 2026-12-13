# 拉海洛 · 星环之海

3.0–3.4 初始视角的 Three.js 动态背景。雪山、两侧雪岸、倒悬网格、星环与浮石均由程序生成。湖面通过镜像相机实时反射场景。四个时段共用同一机位和地形，在切换时连续插值环境光与材质颜色，动画不中断。画面没有角色、游戏控件或音乐。

## 地形网格波

[波浪设置截图](./outputs/wave-settings.png) · [黄昏波浪预览](./outputs/Terrain-wave.mp4) · [同步对照视频](./outputs/Wave-comparison.mp4)（上方 v1.1.0，下方为本次优化，均以各自默认速度播放）

在设置里选「网格波浪」。调节滑块时，预览和已应用的壁纸即时更新，设置自动保存在本机。点击「暂停动画」，把进度拖到 1.86 秒左右，可以对照两侧雪坡。拖到约 2.8 秒可以观察波峰在中央山脊收拢。点击「从头播放」从本轮起点继续。已有用户会保留保存的参数，点「实机预设 · 默认」套用新节奏。「旧版慢速」可切回原先每 10 秒一轮的参数。两种预设都只调整网格。

| 参数 | 默认 | 作用 |
|---|---|---|
| 覆盖范围 | 26% | 低亮波带宽度占传播路径的比例，两端另有渐变 |
| 高亮宽度 | 5% | 控制波峰中心亮线的宽度 |
| 外围亮度 | 38% | 调节波峰外网格的相对亮度 |
| 发光强度 | 100% | 统一调整水面和山坡网格的亮度，0% 可关闭下方网格 |
| 淡入、淡出 | 0.4 秒、1.3 秒 | 控制波带前缘出现与尾部退去的时长 |
| 波动速度 | 2.45× | 控制波峰前进速度，默认走完全程约 2.12 秒 |
| 循环周期 | 4.76 秒 | 相邻两道波的出发间隔，与光照时段的轮换独立 |

速度较慢、周期较短时，下一波可能在上一波消失前出发。网格贴合实际的雪岸和山体。山坡的细碎起伏经过平滑处理，沿每个方向可见的山脊计算左右两翼的进度，波峰在远处中央收拢。水面反射与主镜头共用波浪位置。顶部倒悬网格保持独立运动。静态后备模式不支持波浪动画。

## Windows 动态壁纸

完整解压 [Windows x64 便携包](./outputs/WuwaLogin-win-x64.zip)，双击 `WuwaLogin.exe`。在预览里点击“应用到主屏幕”，双击系统托盘的星环图标可再次打开设置。修改即时生效，关闭预览会继续播放。右键托盘可停止壁纸或退出。程序只在运行期间把独立窗口放到主屏幕图标后方，不修改系统壁纸文件和开机启动项。

需要 Windows 10 22H2 或 Windows 11 x64、.NET Framework 4.8 和 [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。桌面挂载依赖 Explorer 的窗口结构，找不到图层时会保留预览。Explorer 重启或显示配置改变后，必要时请重新应用。设置保存在本机 `%LOCALAPPDATA%\WuwaLogin\WebView2` 浏览器配置内。用 `WuwaLogin.exe --preview` 打开纯预览，或用浏览器离线打开 [index.html](./index.html)。

## 设置

点击画面或按 S 打开设置。默认按深圳时间每天自动播放。起点参考 [深圳 12 月日照表](https://www.timeanddate.com/sun/china/shenzhen?month=12)，使用固定的 UTC+8 时间表，全年相同。每个时间点开始向新时段平滑渐变，持续 20 分钟或本时段时长的一半，取较短值。可调整各时段起点，夜晚跨过午夜。手动切换使用 3 秒平滑插值。循环模式默认每轮 15 分钟，也可选 1、5、30、60 或 120 分钟。清晨、白天、黄昏、夜晚分别占 20%、34%、12%、34%，进入循环时从晨光开始。

| 按键 | 效果 | 自动模式下的渐变起点 |
| --- | --- | --- |
| 1 | 固定清晨 | 06:35 |
| 2 | 固定白天 | 08:00 |
| 3 | 固定黄昏 | 17:30 |
| 4 | 固定夜晚 | 18:05 |
| 0 | 恢复自动切换 | 按设置 |
| 5 | 循环播放 | 按周期 |
| F | 浏览器全屏切换 | |
| 空格 | 暂停或继续 | |
| S / Esc | 切换设置 / 关闭设置 | |

WebGL 2 不可用时四张静帧按同一套权重渐变，水面停止运动。默认 30 FPS，可选择 24 或 60 FPS。画布最多渲染 3840 × 2160 的等量像素，实际帧率取决于硬件。浏览器中可以使用 `?mode=dawn`、`day`、`dusk`、`night`、`auto`、`loop` 指定模式。

## 项目结构

- `desktop` 包含 C# 托盘程序、桌面图层管理、编译脚本和使用说明。
- `src/main.js` 控制固定机位、渲染、暂停与设置。`src/cycle.js` 管理深圳时间、循环周期和四套色彩。
- `src/wave.js` 定义波浪参数范围、默认值和周期计算。
- `src/land.js` 用四层轮廓控制山体并生成湖岸宽度纹理，供浅水过渡使用。`src/grid.js` 是雪地和水面共用的波浪着色器。`src/canopy.js` 生成顶部倒悬的三角网格。
- `src/lake.js` 控制湖面的实时反射。`src/sky.js` 和 `src/stone.js` 控制天空、星环与碎石。
- `previews` 保存原生 4K 静帧。`outputs` 包含四图对照和 16 秒缩时演示视频。演示将一分钟的光照循环压缩为 16 秒，水面保持原速。
- `archive/original` 是含山包与镜头移动的原版工程。`archive/outputs` 是旧的离线网页、源码包与视频。原版 Git 标签为 `starfall-original`。
- `archive/experiments` 保留早期实验与原始材质。体积较大的中间帧和缓存不纳入 Git。
- `references` 保存本地提供的参考画面，仅用于对照。包含其他窗口的原始桌面截图放在 Git 忽略的 `references/private`。便携包不包含参考图和旧工程。

## 开发

使用 Node.js 24 和 npm。测试和重绘使用本机 Chrome，可以用环境变量 `CHROME` 指定可执行文件路径。

```powershell
npm.cmd ci
npm.cmd run render
npm.cmd run build
npm.cmd test
.\desktop\build.ps1 -Test
```

软件运行时可用 `.\desktop\build.ps1 -Stage -Test` 在独立目录编译并更新压缩包。桌面构建脚本使用 PowerShell 7 和 .NET Framework 的 x64 C# 编译器，首次运行从 NuGet 获取固定版本的 WebView2 SDK 并校验哈希。`-Test` 在隔离的模拟图层测试 WebView2 出图、模式同步与设置持久化，不挂载真实桌面。

渲染工具在本机回环地址上临时启动服务。测试检查时段边界、四个时段的不同像素、设置保存、非法时间、暂停与恢复等行为。修改着色器后请先重绘再打包。预览视频可用以下命令重建，需要 FFmpeg。

```powershell
node tools/render.mjs 5120 --ultra  # 32∶9 检查图保存到 .cache/ultra
node tools/render.mjs 1920 --wave
ffmpeg -framerate 30 -i .cache/wave/%d.jpg -frames:v 300 -an -c:v libx264 -preset fast -crf 15 -pix_fmt yuv420p -movflags +faststart outputs/Terrain-wave.mp4
node tools/render.mjs 1920 --movie
ffmpeg -framerate 30 -i .cache/frames/%d.jpg -frames:v 480 -an -c:v libx264 -preset fast -crf 16 -pix_fmt yuv420p -movflags +faststart outputs/Lahai-Roi.mp4
```

Three.js 和 simplex-noise 使用 MIT 许可，见 [LICENSES.txt](./LICENSES.txt)。旧版材质来源见 [原版说明](./archive/original/README.md)。新版网页运行时不读取任何游戏文件。
