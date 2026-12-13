# 拉海洛 · 星环之海

3.0–3.4 初始视角的 Three.js 动态背景。雪山、两侧雪岸、倒悬网格、星环与浮石均由程序生成。湖面通过镜像相机实时反射场景。四个时段共用同一机位和地形，在切换时连续插值环境光与材质颜色，动画不中断。画面没有角色、游戏控件或音乐。

## 观看

直接用 Chrome 或 Edge 打开 [index.html](./index.html)。所有运行依赖和后备图都已嵌入，可以离线使用。启用 WebGL 2 和硬件加速以显示动态场景。缺少 WebGL 2 时显示对应时段的静态图。系统偏好减少动态效果时默认暂停，可以手动继续。

点击画面或按 S 打开设置。默认跟随本地时间，四个起始时间可以调整，夜晚延续至次日清晨。固定模式、时间表和帧率在允许本地存储的浏览器中自动保存。默认 30 FPS，可选择 24 或 60 FPS。画布最多渲染 3840 × 2160 的等量像素，实际帧率取决于硬件。切到后台时停止绘制。

| 按键 | 效果 | 默认开始时间 |
| --- | --- | --- |
| 1 | 固定清晨 | 05:00 |
| 2 | 固定白天 | 08:00 |
| 3 | 固定黄昏 | 17:00 |
| 4 | 固定夜晚 | 19:00 |
| 0 | 恢复自动切换 | 按设置 |
| F | 全屏切换 | |
| 空格 | 暂停或继续 | |
| S / Esc | 切换设置 / 关闭设置 | |

页面可用 `?mode=dawn`、`?mode=day`、`?mode=dusk`、`?mode=night`、`?mode=auto` 指定启动模式。本阶段只提供独立网页渲染与设置，没有接管 Windows 桌面或设置开机启动。玄方截图仅用于参考共用的山形与水面。

## 项目结构

- `src/main.js` 控制固定机位、渲染、暂停与设置。`src/cycle.js` 管理本地时间和四套色彩。
- `src/land.js` 包含东西两侧山脊、积雪地貌与湖岸坐标。`src/canopy.js` 生成顶部倒悬的三角网格。
- `src/lake.js` 控制湖面的实时反射。`src/sky.js` 和 `src/stone.js` 控制天空、星环与碎石。
- `previews` 保存原生 4K 静帧。`outputs` 包含四图对照和 16 秒缩时演示视频。演示中的四秒一换仅供对比。
- `archive/original` 是含山包与镜头移动的原版工程。`archive/outputs` 是旧的离线网页、源码包与视频。原版 Git 标签为 `starfall-original`。
- `archive/experiments` 保留早期实验与原始材质。体积较大的中间帧和缓存不纳入 Git。
- `references` 保存本地提供的参考画面，仅用于对照。包含其他窗口的原始桌面截图放在 Git 忽略的 `references/private`。对外分享时只需单独复制生成的 `index.html`。

## 开发

使用 Node.js 24 和 npm。测试和重绘使用本机 Chrome，可以用环境变量 `CHROME` 指定可执行文件路径。

```powershell
npm.cmd ci
npm.cmd run render
npm.cmd run build
npm.cmd test
```

渲染工具在本机回环地址上临时启动服务。测试检查时段边界、四个时段的不同像素、设置保存、非法时间、暂停与恢复等行为。修改着色器后请先重绘再打包。预览视频可用以下命令重建，需要 FFmpeg。

```powershell
node tools/render.mjs 1920 --movie
ffmpeg -framerate 30 -i .cache/frames/%d.jpg -frames:v 480 -an -c:v libx264 -preset fast -crf 16 -pix_fmt yuv420p -movflags +faststart outputs/Lahai-Roi.mp4
```

Three.js 和 simplex-noise 使用 MIT 许可，见 [LICENSES.txt](./LICENSES.txt)。旧版材质来源见 [原版说明](./archive/original/README.md)。新版网页运行时不读取任何游戏文件。
