# 渲染与场景笔记

[返回 WuWaLogin](../README.md)

## 从 UE 5.9 回到实时壁纸

[三场景局部对比](../outputs/Snow-scenes.jpg)左列为上一版，右列为更新雪面材质和水线后的壁纸。[15 秒实速演示](../outputs/Snow-wallpaper.mp4)依次展示拉海洛、玄方和黎娜西塔的白天水面，每个场景 5 秒。

[UE 工程](../Unreal/Valley/README.md)以同一套 Blender 地形生成四个时段的中性光照。壁纸按世界坐标采样[光照贴图](../src/terrain/valley-light.png)，用现有昼夜权重混合。原有的天空动画、玄方城心光、黎娜西塔潮汐和拉海洛网格脉冲继续实时计算。三种水面都沿折射光线估计与倾斜湖床的交点，按水下行程控制岩纹透射。

拉海洛的主岩与碎石来自 [Three.js 网格](../src/stone.js)。[Blender 导出脚本](../tools/blender/debris.py)将它们变为可编辑对象。UE 中的天空和陨石分别使用天空球和独立网格，便于单独修改。

## 三个场景共用的雪岸与湖床

[左右雪岸 4K 原尺寸对比](../outputs/Snow-banks-4K.png)上排为上一版，下排为当前材质。三个场景共用 [drift.png](../src/terrain/drift.png)，前两个通道保存坡度，第三个通道保存风积雪脊和背风遮蔽。雪粒细节固定在地形表面。通过固定机位投影分配纹理密度，可减少低角度下的拉伸。湖水只负责湿润过渡，白色岸线由雪面几何决定。

用 `./tools/blender/run.ps1 -Script ./tools/blender/snow.py` 生成雪面数据。重新导入 UE 的 `T_drift` 后，按 [UE 工程说明](../Unreal/Valley/README.md)烘焙四个时段的光照。

[三场景雪岸对比](../outputs/Basin-shores.jpg)左列为改动前，右列为新版，每格拼接同一机位的左右两岸。由上到下依次为拉海洛白天、玄方清晨、黎娜西塔白天。[8 秒实速演示](../outputs/Basin-shores.mp4)沿用相同顺序。[拉海洛两岸 4K 原尺寸裁切](../outputs/Lahai-Roi-shores-4K.png)上方为改动前，下方为新版。

三个场景共用 Blender 的连续地形 `Basin`。湖床按参考画面中的浅水范围和原有水深趋势拟合。运行时从同一张[地形贴图](../src/terrain/basin.png)读取水位以下的坡度变化、环境遮蔽和朝向侧光的地形遮挡。拉海洛和黎娜西塔的坡面阴影随时段光源高度变化，玄方按城心方向照亮雪面。细小雪粒影响局部法线，湿雪颜色跟随水位过渡。黎娜西塔还将实时浪高计入浅水和湿雪计算。

## 拉海洛 · 浅水与雪岸

[四时段全景](../outputs/Lahai-Roi-lighting.jpg)展示当前版本。早期水面折射实验可查看[白天 4K 局部对比](../outputs/Lahai-Roi-water-4K.png)和[白天 6 秒实速对比](../outputs/Lahai-Roi-water.mp4)，上方为旧版，下方为初次加入湖床折射的版本。

参考画面中，白天和黄昏的近水能看见暗色岩纹，远湖相对平静。清晨和夜晚的星环倒影更明显。[水面着色器](../src/lake.js)先读取水面正下方的湖床高度，再沿折射方向采样一次，估算光线在水中的行程。岩纹按两个尺度读取山体岩层贴图的凹陷和明暗通道，透过水层的距离越长，岩纹越淡。近岸沉积层按所在横截面的相对深度过渡。

## 玄方 · 倒悬方阵与光照

玄方使用封闭的悬柱、三排建筑和倾斜铺装。每个实体都有前后两圈顶点和六个独立材质面，背面剔除让半透明玻璃只贡献一次亮度。几何由 [xuanfang.js](../src/xuanfang.js) 生成。[Blender 和 UE 工程](../Unreal/Valley/README.md)提供相同的空间结构。

[清晨](../previews/xuanfang-dawn.jpg) · [白天](../previews/xuanfang-day.jpg) · [黄昏](../previews/xuanfang-dusk.jpg) · [夜晚](../previews/xuanfang.jpg)

[清晨实速演示](../outputs/Xuanfang-dawn.mp4) 固定在清晨，时长 12 秒。[清晨前后对比](../outputs/Xuanfang-dawn-comparison.jpg) 上方为 v1.4.0，下方为新版。[四时段预览](../outputs/Xuanfang.mp4) 将一轮光照压缩至 16 秒，水面和光效保持实时速度。参考的 3.5 实机录像呈青灰色，按现有时段归入清晨。白天、黄昏和夜晚沿用各自的配色。

录像中主柱轮廓稳定，变化集中在城心、雪坡和湖面。柱阵固定在相机投影轴上，玻璃底面依靠纵向光丝、内层亮斑和边角高光表现透光。城心与雪坡约每 3 秒起伏一次。远处三排楼群沿倾斜台地展开。星云和雪纹在着色器中生成，录像只用于观察和取样。

[湖面动态对比](../outputs/Xuanfang-water.mp4) 上方是 v1.4.2，下方是 v1.4.4。两版均固定在清晨，以相同速度播放。

[玄方浅水着色器](../src/xuanWater.js) 用四组方向各异的波模拟湖面起伏，周期分别为 4、3、2.4 和 2 秒，组合波形每 12 秒重复。近岸复用山体岩层贴图，叠加沙纹和岩缝。着色器根据视线、水面法线和估算水深计算折射，水下纹理固定在湖床上。远处的镜像相机提供城市和山体倒影。朝向光源的少数波峰会出现银色亮边，柱底的暖色反光单独绘制。

[山脊局部对比](../outputs/Xuanfang-summits.jpg) 左侧是 v1.4.4，右侧是 v1.4.5。上排是清晨西侧山坡，下排是白天东侧山坡。玄方以城心的发光位置计算入射方向和距离衰减，风积雪沿山肩起伏，向下逐渐顺着谷地展开。三个场景都按深度遮挡前后山坡，半透明过渡仅用于水岸。

玄方直接复用三个场景共用的 Blender 地形。着色器依据地形层次改变风吹积雪的走向，陡坡上的雪纹沿沟壑延伸，靠近谷底逐渐转成横向雪带。城心逆光、湖心反光和近岸湿雪保留在玄方的光照分支中。

历史对比可查看[柱底与建筑群局部对比](../outputs/Xuanfang-pillars.jpg)和[四时段动态对比](../outputs/Xuanfang-pillars.mp4)，均为左旧右新。

[柱体和光束](../src/xuanfang.js) 共用城心坐标。304 根悬柱的前后截面在模型空间等宽，远端按透视收窄。柱身和底面共用 UE 生成的[玻璃纹理](../src/terrain/vault-optics.png)，底面随光程改变透射颜色。城心直射光、散射光和台地反射分别存入[光照图](../src/terrain/vault-light.png)的三个通道，对应 UE 的 [vault_light.py](../Unreal/Valley/Tools/vault_light.py)。

UE 在固定机位下为每个切面单独计算[折射图集](../src/terrain/vault-interior.png)。玻璃折射率取 1.49，光线先进入柱内，在首次碰到侧壁或顶面后反射一次。光线经过的夹层纹理为程序生成。桌面版按切面坐标采样，实时合成柱底透光与光丝。构建网格时对城心到各顶点的线段求交，按经过其他柱体的距离衰减光照。相同切面的顶点间使用插值。可查看[同机位局部对照](../outputs/Xuanfang-Crystal.jpg)和[光照循环](../outputs/Xuanfang-Crystal.mp4)。

玄方沿用四个时段起点，进入清晨和夜晚的渐变过程中分别经过破晓、暮蓝。两种过渡光照可单独选择，源于现有画面的插值及地平线、玻璃和天顶的分区调色。夜景使用[本地截图](../references/xuanfang-water.png)校准，清晨参考 3.5 登录录像。白天、黄昏和两种过渡光照仍属推算。可查看[六种光照](../outputs/Xuanfang-Crystal-Six.jpg)。

下方按固定镜头的透视布置 596 根封闭柱体，每根都有顶面和侧壁。参考图和登录录像里，城心附近的柱顶大致齐平，右侧能看到连续暗槽。模型用成组的矮柱和 4 个空位表现这些暗槽，空位数量属于对遮挡区域的推测。Blender 的 `Xuanfang | Causeway` 集合可逐根编辑，导入 UE 时按材质合批。

## 黎娜西塔 · 光照、极光与潮汐

[几何生成器](../src/rinascitaGeometry.js)把天空分为星云穹顶、中心内凹的倾斜涡旋盘和两层折叠的极光帘。云气纹理来自项目提供的无界面参考图。[实时材质](../src/rinascita.js)沿盘面推进云气，极光帘按深度独立摆动，镜像相机从水下观察同一组曲面。涡旋速度只控制盘面流动和星尘轨道。

[清晨](../previews/rinascita-dawn.jpg) · [白天](../previews/rinascita-day.jpg) · [黄昏](../previews/rinascita-dusk.jpg) · [夜晚](../previews/rinascita.jpg) · [设置截图](../outputs/rina-settings.png)

对照 [WuWa Login Screen 四时段参考图](https://pbs.twimg.com/media/GzOAHZ0XUAAVtJH.jpg) 右列的下半圈蓝弧、垂落光丝和云层，分别调整清晨的银蓝、白天的浅金、黄昏的暖粉和夜晚的深蓝。近景图只展示了漩涡下半部，完整构图和漩涡中心沿用项目提供的远景素材。雪坡受光、浅水、浪沫和镜面反射随时段变化。首次进入默认夜晚。三个场景独立记忆时段模式，共用时段起点和循环时长。

[漩涡局部对比](../outputs/Rinascita-vortex.jpg) 左旧右新，从上到下依次为清晨、白天、黄昏、夜晚。[四时段动态预览](../outputs/Rinascita-cycle.mp4) 在 16 秒内演示一轮光照变化，漩涡和潮汐按默认速度播放。

[漩涡对照](../tools/blender/compare.html?world=rinascita&region=vortex) · [湖面对照](../tools/blender/compare.html?world=rinascita&region=tide) · [设置截图](../outputs/tide-settings.png)

在 **黎娜西塔 → 漩涡与潮汐** 拖动「漩涡转速」，范围为原速的 0–100%，每次可调 1%。默认 15%，内圈约 3 分 24 秒一圈。0% 将漩涡和绕行星尘停在当前位置，极光帘和潮汐继续播放。转速自动保存，可单独重置。[转速对比](../outputs/Rinascita-speed.mp4) 左侧为上一版 40%，右侧为新版 15%。

[天空着色器](../src/rinascita.js) 按山脊遮罩采样[无界面截图](../references/rinascita-sky.png)上方的天空，保留偏心亮核、断开的蓝弧和金白云丝。内圈沿倾斜轨道旋转，外圈云气跟随较慢的流线。镜头光晕只出现在天空。雪山使用 Blender 网格，[湖面潮汐](../src/tide.js) 通过水面网格位移和反射扰动表现波峰与白沫。

默认浪型为「远岸潮汐 + 两侧白浪」。远处的弧形浪线参考实机视频，左右近岸的白浪参考实机截图。两侧错峰涌向雪岸，退潮时留下碎沫。雪岸与水面共用波高，湿雪边缘根据像素覆盖率混合。[同一时刻的水面对比](../outputs/Rinascita-surf.mp4) 上方为旧版，下方为新版。点「暂停动画」后将潮汐进度拖到 15% 左右，可同时观察三处浪线。

旧版保存的「远岸潮汐」自动切换为组合浪型，原有周期、强度和漩涡转速沿用。原先选中的「近岸白浪」保留为「仅近岸白浪」。也可切换「仅远岸潮汐」单独查看远景。默认周期 12.4 秒，周期可调 4–16 秒，强度可调 0–150%。切换浪型保留当前进度。

## 4K 材质与实际分辨率

[原生 4K 局部对照](../outputs/Terrain-4K.png) 左侧为之前的 6144 像素宽贴图版本，右侧为本轮新版。两侧关闭网格波，按原生 4K 同机位裁切。从上到下依次为背阴岩壁、向阳山坡和近岸雪地。也可以打开[材质滑动对照](../tools/blender/compare.html?pair=quiet&region=nearEast)，切换场景和局部。

4K 设置表示每块屏幕各自的渲染像素上限。桌面版按显示器物理像素和所选上限中较小的一方渲染，设置底部会显示预计尺寸或已运行画布的实测尺寸。例如在 2560 × 1440 的屏幕上选择 4K，实际画布为 2560 × 1440。多屏同时运行时，各屏独立绘制完整画面，GPU 和显存开销随屏幕数量增长。

## Blender 地形

以 1280 × 720 初始画面标记山脊与断面，沿相机射线布置四层网格。分水岭、岩肩、矮脊和雪原各有独立的坡度与深度范围。右壁沟线同时决定几何凹陷和积雪分布。第五个网格 `Basin` 由 239 个横截面组成，每个横截面从西岸经湖床连到东岸。三个顶点组 `West`、`Bed`、`East` 在水下交界处共享顶点。五个网格共 179,592 个三角形。

[岩肩局部网格](../outputs/Ridge-mesh.png) 用灰蓝、金色、青绿色分别标出迎面坡、山顶和背坡。固定机位看到的山脊是视线与山肩相切的位置。网格越过这条线后继续升高到峰顶，再向后下降一段。前后坡共享顶点和法线。背坡深度按壁纸机位估算，模型保留开放的后缘。

在 Blender 的大纲视图中单选 `Buttress`，在 3D 视图右上角开启「显示叠加层」。将鼠标移到 3D 视图内，按小键盘 `/` 隔离，再按 `Tab` 进入编辑模式。按 `Alt+A` 取消选择，在对象数据属性的顶点组中选中 `Lee slope` 并点击「选择」，按小键盘 `.` 聚焦，再按住鼠标中键旋转观察。`Silhouette` 和 `Summit` 分别标记可见脊线与实际峰顶。其他三层也有相同的顶点组。

- [terrain.py](../tools/blender/terrain.py) 在 Blender 内生成网格和 UV，用 NumPy 按地表函数离线烘焙 [8192 × 2816 主贴图](../src/terrain/relief.jpg)。红色通道表示积雪覆盖，绿色通道表示局部坡面明暗，蓝色通道表示凹凸细节。16∶9 视野占贴图宽度的 75%，约 6144 个横向采样。用 FFmpeg 输出 4∶4∶4 JPEG，保留各通道的空间分辨率。运行时按线性数据读取，三个场景共用相同的素材。
- [strata.py](../tools/blender/strata.py) 单独烘焙 [2048 × 1024 可平铺细节贴图](../src/terrain/strata.jpg)。三个通道分别存储岩石凹陷与裂纹、断面明暗和风吹积雪。Three.js 用不同尺度和走向采样，按积雪覆盖量分配岩石和雪脊，近岸使用同一张细节贴图。Blender 工程预览主贴图，最终效果以桌面程序为准。
- [valley.glb](../src/terrain/valley.glb) 包含顶点、法线、UV 和自定义属性。山体的 tier 与 crestV 指定层次和脊线。`westShore` 和 `eastShore` 记录每个横截面与静水面的两个交点，岸边 UV 的 U 分量记录风蚀强度。
- [basin.png](../src/terrain/basin.png) 随网格生成，尺寸为 1536 × 477。红色通道用带符号平方根编码高度，绿色通道记录八个方向的环境遮蔽，蓝色通道记录侧光方向的最大遮挡坡度。[basin.js](../src/basin.js) 将世界坐标转换为采样位置。使用 `--mesh-only` 时也会更新这张贴图。
- [relief.py](../tools/blender/relief.py) 共用相机和右壁雪沟参数。[wall_study.py](../tools/blender/wall_study.py) 保留单独的 Cycles 积雪遮罩烘焙试样。完整场景的 Blender 水面用于观察水位，最终水面、光照、星环和动态效果由桌面版实时绘制。

用 PowerShell 在项目根目录执行以下命令。本机使用 Blender 5.3.1，烘焙需要 PATH 中的 FFmpeg。启动器可从 PATH 或 Windows 注册表找到 Blender，也可设置环境变量 BLENDER_EXE。重新生成会覆盖同名模型、材质和缓存工程，手工编辑前建议另存工程。只改网格且沿用现有图集布局时，可在第一条命令末尾追加 `-ScriptArgs '--mesh-only'` 复用已有的主贴图。

```powershell
.\tools\blender\run.ps1 -Script .\tools\blender\terrain.py
.\tools\blender\run.ps1 -Script .\tools\blender\strata.py
node tools/render.mjs 3840 --study
node tools/render.mjs 3840 --study --xuanfang
node tools/render.mjs 3840
node tools/render.mjs 3840 --xuanfang
node tools/render.mjs 3840 --rinascita --lighting
npm.cmd run build
node tools/test.mjs
```

工程生成在 `.cache/blender/valley/valley.blend`。打开后可在相机背景列表中切换实机参考图。对照页默认显示实机与新版，检测到 `.cache/study` 中的画面可关闭网格波。`.cache/fine/before` 和 `.cache/fine/quiet` 保存本轮优化前的有波浪及无波浪静帧，可用于滑动对比。用 `node tools/render.mjs 1920 --bench` 测量渲染耗时，预热 10 帧后采样 60 帧，每帧同步读取一个像素。测量包括读回开销，实际桌面帧率还受系统合成和其他应用影响。

## 地形网格波

[波浪设置截图](../outputs/wave-settings.png) · [白天网格波预览](../outputs/Snow-wallpaper.mp4) · [历史版本波浪对照](../outputs/Wave-comparison.mp4)

在设置里选「网格波浪」。调节滑块时，预览和已应用的壁纸即时更新，设置自动保存在本机。点击「暂停动画」，把进度拖到 1.86 秒左右，可以对照两侧雪坡。拖到约 2.8 秒可以观察波峰在中央山脊收拢。点击「从头播放」从本轮起点继续。已有用户会保留保存的参数，点「实机预设 · 默认」套用新节奏。「旧版慢速」可切回原先每 10 秒一轮的参数。两种预设都只调整网格。

| 参数 | 默认 | 作用 |
|---|---|---|
| 覆盖范围 | 26% | 低亮波带宽度占传播路径的比例，两端另有渐变 |
| 高亮宽度 | 5% | 控制波峰中心亮线的宽度 |
| 外围亮度 | 38% | 调节波峰外网格的相对亮度 |
| 发光强度 | 100% | 调整露出水面的雪岸和山坡网格亮度，0% 关闭地形网格 |
| 淡入、淡出 | 0.4 秒、1.3 秒 | 控制波带前缘出现与尾部退去的时长 |
| 波动速度 | 2.45× | 控制波峰前进速度，默认走完全程约 2.12 秒 |
| 循环周期 | 4.76 秒 | 相邻两道波的出发间隔，与光照时段的轮换独立 |

速度较慢、周期较短时，下一波可能在上一波消失前出发。加载模型后，按各方向可见的山脊计算左右两翼的进度，波峰在远处中央收拢。先渲染原始地形倒影，再在主视角的陆地和雪山上绘制网格，水面、水底和倒影均保持干净。顶部倒悬网格保持独立运动。静态后备模式只显示静帧。

## 设置

点击画面或按 S 打开设置。拉海洛默认使用「真实日照时间」，按固定的 UTC+8 时间表每天播放，全年相同。每个时间点开始向新时段平滑渐变，持续 20 分钟或本时段时长的一半，取较短值。可调整各时段起点，夜晚跨过午夜。手动切换使用 3 秒平滑插值。循环模式默认每轮 15 分钟，也可选 1、5、30、60 或 120 分钟。清晨、白天、黄昏、夜晚分别占 20%、34%、12%、34%，进入循环时从晨光开始。

| 按键 | 效果 | 自动模式下的渐变起点 |
| --- | --- | --- |
| 1 | 固定清晨 | 06:35 |
| 2 | 固定白天 | 08:00 |
| 3 | 固定黄昏 | 17:30 |
| 4 | 固定夜晚 | 18:05 |
| 0 | 恢复自动切换 | 按设置 |
| 5 | 循环播放 | 按周期 |
| 空格 | 暂停或继续 | |
| S / Esc | 切换设置 / 关闭设置 | |

静态后备模式下，每个场景均使用四幅静帧按光照权重渐变。默认 30 FPS，可选择 24 或 60 FPS。渲染上限可选 1080p、1440p 和 4K，按对应 16∶9 的总像素量等比缩放，默认 4K。设置保存在本机并同步到壁纸。高分屏使用集成显卡时，建议先选择 1080p 和 30 FPS。

## 项目结构

- `desktop` 包含 C# 托盘程序、桌面图层管理、编译脚本和使用说明。
- `src/main.js` 控制固定机位、渲染、暂停与设置。`src/cycle.js` 管理真实日照时间、循环周期和四套色彩。
- `src/wave.js` 定义波浪参数范围、默认值和周期计算。
- `src/land.js` 将 Blender 地形接入着色器，计算网格波传播路径和浅水过渡。`src/grid.js` 只绘制陆地上的波浪。`src/canopy.js` 生成顶部倒悬的三角网格。
- `src/lake.js` 控制湖面的实时反射。`src/sky.js` 和 `src/stone.js` 控制天空、星环与碎石。`src/projection.js` 提供构图坐标和碎星轨道。`src/xuanfang.js` 生成玄方夜空、倒悬方阵和光点。
- `previews` 保存原生 4K 静帧。`outputs` 包含四图对照、4K 裁切和早期材质的 16 秒演示。拉海洛演示将一分钟的光照循环压缩为 16 秒，水面保持原速。
- `archive/original` 是含山包与镜头移动的原版工程。`archive/outputs` 是历史源码包与视频。原版 Git 标签为 `starfall-original`。
- `archive/experiments` 保留早期实验与原始材质。体积较大的中间帧和缓存不纳入 Git。
- `references` 保存参考画面。黎娜西塔的无界面截图作为天空纹理编入桌面程序。带登录信息的截图仅供本地使用，新增私人素材请放入 Git 忽略的 `references/private`。缺少拉海洛清晨、白天或初始镜头的本地截图时，对照页使用 v1.2.0 的同机位渲染。

## 开发

使用 Node.js 24.2+、npm 和 PowerShell 7。测试和重绘使用本机 Chrome，可以用环境变量 `CHROME` 指定可执行文件路径。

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
node tools/render.mjs 1920 --xuanfang --movie --dawn
ffmpeg -framerate 30 -i .cache/xuan-dawn-frames/%d.jpg -frames:v 360 -an -c:v libx264 -preset fast -crf 15 -pix_fmt yuv420p -movflags +faststart outputs/Xuanfang-dawn.mp4
node tools/render.mjs 1920 --xuanfang --movie
ffmpeg -framerate 30 -i .cache/xuan-frames/%d.jpg -frames:v 480 -an -c:v libx264 -preset fast -crf 15 -pix_fmt yuv420p -movflags +faststart outputs/Xuanfang.mp4
node tools/render.mjs 1920 --movie
ffmpeg -framerate 30 -i .cache/frames/%d.jpg -frames:v 480 -an -c:v libx264 -preset fast -crf 16 -pix_fmt yuv420p -movflags +faststart outputs/Lahai-Roi.mp4
```

Three.js 和 simplex-noise 使用 MIT 许可，见 [LICENSES.txt](../LICENSES.txt)。旧版材质来源见 [原版说明](../archive/original/README.md)。新版桌面程序运行时不读取任何游戏文件。
