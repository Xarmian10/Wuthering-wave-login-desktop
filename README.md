# 鸣潮动态壁纸 · 黎娜西塔、拉海洛与玄方

打开 [离线壁纸](./index.html)，点击画面或按 S，从设置顶部的「壁纸场景」切换。场景选择保存在本机。首次打开默认拉海洛。三个场景共用 Blender 雪山、雪岸和固定镜头，Three.js 按需创建当前场景，切换后只绘制选中的场景。

- **黎娜西塔 2.0–2.8**　[四时段预览](./outputs/Rinascita-lighting.jpg) · [16 秒演示](./outputs/Rinascita.mp4) · [潮汐分解](./outputs/Rinascita-tide.jpg)。青蓝光幕沿漩涡的弧线起伏，湖面实时反射天空和雪山。
- **拉海洛 3.0–3.4**　[四时段预览](./outputs/comparison.jpg) · [16 秒演示](./outputs/Lahai-Roi.mp4)。保留自动光照、时段循环与网格波。碎星由单独定义断口和厚度的岩块组成，拖尾亮带与碎片群共用一条弯曲的轨迹。
- **玄方 3.5–3.8**　[四时段预览](./outputs/Xuanfang-lighting.jpg) · [16 秒演示](./outputs/Xuanfang.mp4)。首次进入为夜晚。清晨参考实机视频的青灰天空和暖光，夜晚参考[深蓝星空截图](./references/xuanfang-water.png)。白天和黄昏的配色从雪谷参考图推定。

[实机滑动对照](./tools/blender/compare.html) 可放大碎星、拖尾或水面。三个场景使用镜像相机绘制倒影。启动时生成两组水面坡度纹理，叠加不同方向与尺度的波纹。远处通过多级纹理过滤收敛到平缓水面，近岸用雪岸轮廓控制浅水过渡。拉海洛白天和黄昏压低反射，玄方保留建筑和光点的倒影。

## 玄方 · 倒悬方阵与光照

[清晨](./previews/xuanfang-dawn.jpg) · [白天](./previews/xuanfang-day.jpg) · [黄昏](./previews/xuanfang-dusk.jpg) · [夜晚](./previews/xuanfang.jpg)

[柱底与建筑群局部对比](./outputs/Xuanfang-pillars.jpg) · [四时段动态对比](./outputs/Xuanfang-pillars.mp4)。两份对比均为左旧右新。柱底用半透明玻璃、内层竖纹、亮边和局部光斑表现透光，较大的底面单独绘制光晕。谷底三排建筑用前景暗部、背光屋顶、雾气和地面反光区分距离。

[柱体和光束](./src/xuanfang.js) 共用一组投影轴。每根柱子的前后截面以相同向量平移，程序按固定镜头检查 292 根柱体的对应边平行。光照同步作用于星空、柱面、雪谷、湖面和倒影。玄方和拉海洛分别记忆光照模式，共用时段起点和循环时长。可用 `?world=xuanfang&mode=dawn` 直接预览清晨。

## 黎娜西塔 · 光照、极光与潮汐

[清晨](./previews/rinascita-dawn.jpg) · [白天](./previews/rinascita-day.jpg) · [黄昏](./previews/rinascita-dusk.jpg) · [夜晚](./previews/rinascita.jpg) · [设置截图](./outputs/rina-settings.png)

对照 [WuWa Login Screen 四时段参考图](https://pbs.twimg.com/media/GzOAHZ0XUAAVtJH.jpg) 右列的下半圈蓝弧、垂落光丝和云层，分别调整清晨的银蓝、白天的浅金、黄昏的暖粉和夜晚的深蓝。近景图只展示了漩涡下半部，完整构图和漩涡中心沿用项目提供的远景素材。雪坡受光、浅水、浪沫和镜面反射随时段变化。首次进入默认夜晚。三个场景独立记忆时段模式，共用时段起点和循环时长。

[漩涡局部对比](./outputs/Rinascita-vortex.jpg) 左旧右新，从上到下依次为清晨、白天、黄昏、夜晚。[四时段动态预览](./outputs/Rinascita-cycle.mp4) 在 16 秒内演示一轮光照变化，漩涡和潮汐按默认速度播放。

[漩涡对照](./tools/blender/compare.html?world=rinascita&region=vortex) · [湖面对照](./tools/blender/compare.html?world=rinascita&region=tide) · [设置截图](./outputs/tide-settings.png)

在 **黎娜西塔 → 漩涡与潮汐** 拖动「漩涡转速」，范围为原速的 0–100%，每次可调 1%。默认 15%，内圈约 3 分 24 秒一圈。0% 将漩涡和绕行星尘停在当前位置，极光帘和潮汐继续播放。转速自动保存，可单独重置。[转速对比](./outputs/Rinascita-speed.mp4) 左侧为上一版 40%，右侧为新版 15%。

[天空着色器](./src/rinascita.js) 按山脊遮罩采样[无界面截图](./references/rinascita-sky.png)上方的天空，保留偏心亮核、断开的蓝弧和金白云丝。内圈沿倾斜轨道旋转，外圈云气跟随较慢的流线。镜头光晕只出现在天空。雪山使用 Blender 网格，[湖面潮汐](./src/tide.js) 通过水面网格位移和反射扰动表现波峰与白沫。

默认浪型为「远岸潮汐 + 两侧白浪」。远处的弧形浪线参考实机视频，左右近岸的白浪参考实机截图。两侧错峰涌向雪岸，退潮时留下碎沫。雪岸与水面共用波高，湿雪边缘根据像素覆盖率混合。[同一时刻的水面对比](./outputs/Rinascita-surf.mp4) 上方为旧版，下方为新版。点「暂停动画」后将潮汐进度拖到 15% 左右，可同时观察三处浪线。

旧版保存的「远岸潮汐」自动切换为组合浪型，原有周期、强度和漩涡转速沿用。原先选中的「近岸白浪」保留为「仅近岸白浪」。也可切换「仅远岸潮汐」单独查看远景。默认周期 12.4 秒，周期可调 4–16 秒，强度可调 0–150%。切换浪型保留当前进度。

## 4K 材质与实际分辨率

[原生 4K 局部对照](./outputs/Terrain-4K.png) 左侧为之前的 6144 像素宽贴图版本，右侧为本轮新版。两侧关闭网格波，按原生 4K 同机位裁切。从上到下依次为背阴岩壁、向阳山坡和近岸雪地。也可以打开[材质滑动对照](./tools/blender/compare.html?pair=quiet&region=nearEast)，切换场景和局部。

4K 设置表示每块屏幕各自的渲染像素上限。桌面版按显示器物理像素和所选上限中较小的一方渲染，设置底部会显示预计尺寸或已运行画布的实测尺寸。例如在 2560 × 1440 的屏幕上选择 4K，实际画布为 2560 × 1440。多屏同时运行时，各屏独立绘制完整画面，GPU 和显存开销随屏幕数量增长。

## Blender 地形

以 1280 × 720 初始画面标记山脊与断面，沿相机射线布置四层网格。分水岭、岩肩、矮脊和雪原各有独立的坡度与深度范围。右壁沟线同时决定几何凹陷和积雪分布。近岸另用两个网格建模，每岸附带 239 个按距离对数采样的水线位置。六个网格共 166,280 个三角形。深度由固定视角估算，适合当前壁纸机位。

- [terrain.py](./tools/blender/terrain.py) 在 Blender 内生成网格和 UV，用 NumPy 按地表函数离线烘焙 [8192 × 2816 主贴图](./src/terrain/relief.jpg)。红色通道表示积雪覆盖，绿色通道表示局部坡面明暗，蓝色通道表示凹凸细节。16∶9 视野占贴图宽度的 75%，约 6144 个横向采样。用 FFmpeg 输出 4∶4∶4 JPEG，保留各通道的空间分辨率。运行时按线性数据读取，三个场景共用相同的素材。
- [strata.py](./tools/blender/strata.py) 单独烘焙 [2048 × 1024 可平铺细节贴图](./src/terrain/strata.jpg)。三个通道分别存储岩石凹陷与裂纹、断面明暗和风吹积雪。Three.js 用不同尺度和走向采样，按积雪覆盖量分配岩石和雪脊，近岸使用同一张细节贴图。Blender 工程预览主贴图，最终效果以网页和桌面程序为准。
- [valley.glb](./src/terrain/valley.glb) 包含顶点、法线、UV 和自定义属性。山体的 tier 与 crestV 指定层次和脊线，岸边的 shore 控制浅水过渡，岸边 UV 的 U 分量记录风蚀强度。网页把 GLB、贴图和十二幅后备画面一起内嵌。Blender 只在制作资产时使用。
- [relief.py](./tools/blender/relief.py) 共用相机和右壁雪沟参数。[wall_study.py](./tools/blender/wall_study.py) 保留单独的 Cycles 积雪遮罩烘焙试样。完整场景的 Blender 水面用于观察水位，最终水面、光照、星环和动态效果由网页绘制。

用 PowerShell 在项目根目录执行以下命令。本机使用 Blender 5.3.1，烘焙需要 PATH 中的 FFmpeg。启动器可从 PATH 或 Windows 注册表找到 Blender，也可设置环境变量 BLENDER_EXE。重新生成会覆盖同名模型、材质和缓存工程，手工编辑前建议另存工程。

```powershell
.\tools\blender\run.ps1 -Script .\tools\blender\terrain.py
.\tools\blender\run.ps1 -Script .\tools\blender\strata.py
node tools/render.mjs 3840 --study
node tools/render.mjs 3840 --study --xuanfang
node tools/render.mjs 3840
node tools/render.mjs 3840 --xuanfang
node tools/render.mjs 3840 --rinascita --lighting
node build.mjs
node tools/test.mjs
```

工程生成在 `.cache/blender/valley/valley.blend`。打开后可在相机背景列表中切换实机参考图。对照页默认显示实机与新版，检测到 `.cache/study` 中的画面可关闭网格波。`.cache/fine/before` 和 `.cache/fine/quiet` 保存本轮优化前的有波浪及无波浪静帧，可用于滑动对比。用 `node tools/render.mjs 1920 --bench` 测量渲染耗时，预热 10 帧后采样 60 帧，每帧同步读取一个像素。测量包括读回开销，实际桌面帧率还受系统合成和其他应用影响。

## 地形网格波

[波浪设置截图](./outputs/wave-settings.png) · [黄昏波浪预览](./outputs/Terrain-wave.mp4) · [历史版本波浪对照](./outputs/Wave-comparison.mp4)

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

速度较慢、周期较短时，下一波可能在上一波消失前出发。网格贴合实际的雪岸和山体。加载模型后，按各方向可见的山脊计算左右两翼的进度，波峰在远处中央收拢。水面反射与主镜头共用波浪位置。顶部倒悬网格保持独立运动。静态后备模式不支持波浪动画。

## Windows 动态壁纸

从 [GitHub Release v1.3.0](https://github.com/Xarmian10/Wuthering-wave-login-desktop/releases/tag/v1.3.0) 下载 [Windows x64 便携包](https://github.com/Xarmian10/Wuthering-wave-login-desktop/releases/download/v1.3.0/WuwaLogin-win-x64.zip)，完整解压到固定位置。先从托盘退出旧版，再运行 `WuwaLogin\WuwaLogin.exe`。请保留同目录的网页、DLL 和说明文件。

在设置底部的「显示位置」选择单块显示器或「全部屏幕」，点击应用按钮。列表标出 Windows 显示编号、主屏和分辨率。程序记住上一次选择。双击托盘图标可以更换目标。场景、帧率、暂停和网格波参数会同步到所有活动屏幕。每块屏幕使用独立窗口和相机比例。

「全部屏幕」模式会跟随扩展桌面的显示器接入和断开。若单独指定的屏幕断开，程序停止壁纸并打开设置供重新选择。右键托盘可停止壁纸或退出。程序运行时将窗口放到桌面图标后方，保留原系统壁纸。

「开机自启」默认关闭。开启后，应用在当前用户的 [Windows 登录启动项](https://learn.microsoft.com/en-us/windows/win32/setupapi/run-and-runonce-registry-keys) 中登记程序路径及所选屏幕，登录后直接运行壁纸并显示托盘图标。点击应用会同步更新目标屏幕。指定屏幕或桌面层暂时不可用时，程序等待后重试，仍不可用则打开设置。关闭开关即可移除本程序的启动项。移动软件目录前请关闭自启，在新位置重新开启。

需要 Windows 10 22H2 或 Windows 11 x64、.NET Framework 4.8 和 [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。桌面挂载依赖 Explorer 的窗口结构，找不到图层时会保留预览。Explorer 重启或显示配置改变后，必要时请重新应用。设置保存在本机 `%LOCALAPPDATA%\WuwaLogin\WebView2` 浏览器配置内。用 `WuwaLogin.exe --preview` 打开纯预览，或用浏览器离线打开 [index.html](./index.html)。

## 设置

点击画面或按 S 打开设置。拉海洛默认按深圳时间每天自动播放。起点参考 [深圳 12 月日照表](https://www.timeanddate.com/sun/china/shenzhen?month=12)，使用固定的 UTC+8 时间表，全年相同。每个时间点开始向新时段平滑渐变，持续 20 分钟或本时段时长的一半，取较短值。可调整各时段起点，夜晚跨过午夜。手动切换使用 3 秒平滑插值。循环模式默认每轮 15 分钟，也可选 1、5、30、60 或 120 分钟。清晨、白天、黄昏、夜晚分别占 20%、34%、12%、34%，进入循环时从晨光开始。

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

静态后备模式下，每个场景均使用四幅静帧按光照权重渐变。默认 30 FPS，可选择 24 或 60 FPS。渲染上限可选 1080p、1440p 和 4K，按对应 16∶9 的总像素量等比缩放，默认 4K。设置保存在本机并同步到壁纸。高分屏使用集成显卡时，建议先选择 1080p 和 30 FPS。用 `?world=rinascita`、`?world=lahai` 或 `?world=xuanfang` 指定场景。三个场景均可使用 `?mode=dawn`、`day`、`dusk`、`night`、`auto`、`loop` 指定模式。

## 项目结构

- `desktop` 包含 C# 托盘程序、桌面图层管理、编译脚本和使用说明。
- `src/main.js` 控制固定机位、渲染、暂停与设置。`src/cycle.js` 管理深圳时间、循环周期和四套色彩。
- `src/wave.js` 定义波浪参数范围、默认值和周期计算。
- `src/land.js` 将 Blender 地形接入着色器，计算网格波传播路径和浅水过渡。`src/grid.js` 是雪地和水面共用的波浪着色器。`src/canopy.js` 生成顶部倒悬的三角网格。
- `src/lake.js` 控制湖面的实时反射。`src/sky.js` 和 `src/stone.js` 控制天空、星环与碎石。`src/projection.js` 提供构图坐标和碎星轨道。`src/xuanfang.js` 生成玄方夜空、倒悬方阵和光点。
- `previews` 保存原生 4K 静帧。`outputs` 包含四图对照、4K 裁切和早期材质的 16 秒演示。拉海洛演示将一分钟的光照循环压缩为 16 秒，水面保持原速。
- `archive/original` 是含山包与镜头移动的原版工程。`archive/outputs` 是旧的离线网页、源码包与视频。原版 Git 标签为 `starfall-original`。
- `archive/experiments` 保留早期实验与原始材质。体积较大的中间帧和缓存不纳入 Git。
- `references` 保存参考画面。黎娜西塔的无界面截图作为天空纹理内嵌到离线网页。带登录信息的截图仅供本地使用，新增私人素材请放入 Git 忽略的 `references/private`。缺少拉海洛清晨、白天或初始镜头的本地截图时，对照页使用 v1.2.0 的同机位渲染。

## 开发

使用 Node.js 24 和 npm。测试和重绘使用本机 Chrome，可以用环境变量 `CHROME` 指定可执行文件路径。

```powershell
npm.cmd run render
npm.cmd run build
npm.cmd test
```

桌面程序使用 .NET Framework 的 x64 C# 编译器和 WebView2。运行 `WuwaLogin.exe --self-test` 会在当前工作目录下创建独立的浏览器配置与模拟桌面，测试左右双屏、单屏切换、断开重连、分辨率上限、场景同步和设置持久化。

渲染工具在本机回环地址上临时启动服务。测试检查时段边界、四个时段的不同像素、设置保存、非法时间、暂停与恢复等行为。修改着色器后请先重绘再打包。预览视频可用以下命令重建，需要 FFmpeg。

```powershell
node tools/render.mjs 5120 --ultra  # 32∶9 检查图保存到 .cache/ultra
node tools/render.mjs 1920 --wave
ffmpeg -framerate 30 -i .cache/wave/%d.jpg -frames:v 300 -an -c:v libx264 -preset fast -crf 15 -pix_fmt yuv420p -movflags +faststart outputs/Terrain-wave.mp4
node tools/render.mjs 1920 --rinascita --movie
ffmpeg -framerate 30 -i .cache/rinascita-frames/%d.jpg -frames:v 480 -an -c:v libx264 -preset fast -crf 15 -pix_fmt yuv420p -movflags +faststart outputs/Rinascita.mp4
node tools/render.mjs 1920 --rinascita --movie --lighting
ffmpeg -framerate 30 -i .cache/rinascita-frames/%d.jpg -frames:v 480 -an -c:v libx264 -preset fast -crf 15 -pix_fmt yuv420p -movflags +faststart outputs/Rinascita-cycle.mp4
node tools/render.mjs 1280 --rinascita --shore --movie
ffmpeg -framerate 30 -i .cache/shore-frames/%d.jpg -frames:v 372 -an -c:v libx264 -preset fast -crf 15 -pix_fmt yuv420p -movflags +faststart outputs/Rinascita-shore.mp4
node tools/render.mjs 1920 --xuanfang --movie
ffmpeg -framerate 30 -i .cache/xuan-frames/%d.jpg -frames:v 480 -an -c:v libx264 -preset fast -crf 16 -pix_fmt yuv420p -movflags +faststart outputs/Xuanfang.mp4
node tools/render.mjs 1920 --movie
ffmpeg -framerate 30 -i .cache/frames/%d.jpg -frames:v 480 -an -c:v libx264 -preset fast -crf 16 -pix_fmt yuv420p -movflags +faststart outputs/Lahai-Roi.mp4
```

Three.js 和 simplex-noise 使用 MIT 许可，见 [LICENSES.txt](./LICENSES.txt)。旧版材质来源见 [原版说明](./archive/original/README.md)。新版网页运行时不读取任何游戏文件。
