# 三场景 · Unreal Engine 5.9

双击 `Valley.uproject` 打开默认关卡 `/Game/Valley/Lahai`。在大纲里选中 `Valley | Lahai 16x9`，右键选择通过该相机观察，或按播放进入相机视角。原始构图采用 16∶9 画幅、79° 垂直视场角。天空按这个机位投影，适合固定镜头。

在内容浏览器的 `Valley` 目录选择另外两个关卡。每个关卡都有自己的 16∶9 相机和镜面采集。三个关卡共用五组地形网格。

| 关卡 | Blender 编辑文件 | 可编辑内容 |
| --- | --- | --- |
| `Xuanfang` · 夜晚 | `SourceArt/Xuanfang.blend` | 304 根悬柱、596 根下方柱体和 125 栋楼可逐个选择。下方柱阵位于 `Xuanfang \| Causeway` 集合。天空球和柱底光晕可单独隐藏。 |
| `Rinascita` · 白天 | `SourceArt/Rinascita.blend` | 星云穹顶、涡旋盘、远近两层极光帘各自独立。切换 `Vortex` 可查看盘后的云气。 |

仓库包含三个 UE 关卡及其材质、网格和贴图。上表两个 Blender 编辑文件由下文的[重建步骤](#重建玄方和黎娜西塔)在本机生成。

Blender 和 UE 使用第 1.86 秒的分层发光材质。建筑各面的颜色和透明度分别烘焙到 UV 图集。黎娜西塔保留参考图的云气细节，按固定镜头给各个曲面分配纹理。桌面版使用相同的几何生成规则，实时计算柱光、星尘、涡旋、极光和倒影。Blender 文件里的湖面用于构图，UE 湖面通过动态波纹采样该关卡的镜面图。

### 玄方柱底透光

在已导入的玄方工程中打开 `/Game/Valley/Xuanfang`，连接下文的 MCP 服务。`M_XuanfangVault` 的 `CoreLight` 控制城心光强度，默认值 0.89。`InternalReflection` 控制玻璃内部反射，默认值 1。Blender 读取合成图集 `XuanfangVault.png`。UE 分别读取 `XuanfangVaultBody.png` 和 `XuanfangVaultInterior.png`，再按世界坐标计算主光。下列步骤会更新玄方的源文件、材质和关卡截图。

```powershell
$cli = '.\Unreal\Valley\Tools\mcp.mjs'
node $cli status Xuanfang
node $cli vault bake
node tools/render.mjs 3840 --xuanfang --backdrop
.\tools\blender\run.ps1 -Script .\tools\blender\backgrounds.py -ScriptArgs @('--one','Xuanfang')
node $cli vault apply
node tools/render.mjs 3840 --xuanfang
```

`vault bake` 先用 [vault-rays.mjs](../../tools/blender/vault-rays.mjs) 输出每根柱子的底角和三个棱向量，再用 [vault_interior.py](Tools/vault_interior.py) 在 UE 内计算入射、折射和一次内部反射，将透射率、局部高光和夹层明暗分别存入 RGB 三通道。改动柱阵或机位后需要重烘焙。`vault apply` 更新悬柱网格、图集与材质，重新采集倒影，再输出 UE 截图。UE 和 Blender 保留夜景机位，桌面渲染器负责六种光照的时序。

### 重建玄方和黎娜西塔

先用 `tools/blender/terrain.py` 生成共享的 `.cache/blender/valley/valley.blend`。以下命令会重建两套同名源文件，手工修改请另存。

```powershell
node tools/render.mjs 3840 --xuanfang --backdrop
node tools/render.mjs 3840 --rinascita --backdrop
.\tools\blender\run.ps1 -Script .\tools\blender\backgrounds.py
```

在 UE 中重新导入 `SourceArt` 对应的 GLB 和各层 PNG。新工程首次导入可用 `node $cli mesh .\Unreal\Valley\SourceArt\Xuanfang.glb`，黎娜西塔同理。启动下文的 MCP 后运行 `node $cli run .\Unreal\Valley\Tools\backgrounds.py` 创建背景材质。以玄方为例，下面的命令更新关卡和镜面。操作黎娜西塔时将关卡名替换为 `Rinascita`。

```powershell
$tools = '.\Unreal\Valley\Tools'
$cli = "$tools\mcp.mjs"
node $cli run "$tools\scene.py" Xuanfang
node $cli mirror Xuanfang
# 在 UE 中导入或重新导入 SourceArt/XuanfangLakeMirror.png，资产名为 T_XuanfangLakeMirror。
node $cli run "$tools\materials.py" Xuanfang
node $cli run "$tools\scene.py" Xuanfang
node $cli run "$tools\capture.py" Xuanfang
```

调整地形光照后，再采集一次镜面并重新导入，倒影即可匹配新的亮度。输出图在 `outputs/Xuanfang-UE5.png` 和 `outputs/Rinascita-UE5.png`。下文的四时段中性光照采集仍使用拉海洛关卡。

## 用本机 MCP 输出 4K

在仓库根目录用 PowerShell 执行。先关闭该工程的交互窗口，给后台编辑器独占使用工程。脚本默认使用本机的 `E:\Epic Games\UE_5.9`，可通过 `-Engine` 指定其他安装目录。

```powershell
.\Unreal\Valley\Start-MCP.ps1
```

脚本返回编辑器进程号，默认打开拉海洛。启动时可用 `-Level Xuanfang` 或 `-Level Rinascita` 指定关卡。等待启动完成后运行下列命令。第一条查询会返回 `unreal-mcp`、引擎版本、工具列表、当前关卡以及场景内网格和材质。指定关卡时可用 `node $cli status Xuanfang` 确认工程路径和当前关卡。

```powershell
$cli = '.\Unreal\Valley\Tools\mcp.mjs'
node $cli status
node $cli run .\Unreal\Valley\Tools\capture.py
node $cli close
```

服务使用 Epic 内置 Model Context Protocol 插件，地址为 `http://127.0.0.1:18759/mcp`。客户端依赖 Node.js，实测版本为 24。通过 MCP 执行的 Python 能修改工程，请仅在本机运行可信脚本。最后一条命令退出后台编辑器并关闭端口。

Codex 的项目级配置位于 [config.toml](../../.codex/config.toml)，服务名为 `unreal_valley`。在仓库根目录执行 `codex mcp get unreal_valley` 可查看连接配置。启动编辑器后，在该项目的新会话中可通过 `call_tool` 访问编辑器工具。保留后台服务时，跳过上面的 `close` 命令。

渲染脚本读取关卡相机，在 UE 中预热十帧并同步写入 `outputs/Valley-UE5.png`，覆盖上次输出。水面使用引擎时间，波纹会随采样时刻变化。

## 场景与材质

- `Content/Valley` 内含关卡、网格、纹理和材质，日常打开和渲染直接使用这些资产。
- 地形来自 `src/terrain/valley.glb`。四组山体分别为 Divide、Buttress、Spurs、Snowfield。Basin 将两岸和水底连成一个网格。DX11 下关闭 Nanite，以原始网格渲染。
- `M_Ridges` 和 `M_SnowShelf` 从 relief、strata 和 basin 提取多尺度高度、凹陷和可见天空比例。近岸使用 `T_drift` 的坡度与背风遮蔽细节，固定机位投影保留两岸的纹理密度。独立水面 `M_GlacialLake` 根据湖底高度与视角调整透射，波纹扰动固定机位的镜像采样。
- `M_Firmament` 使用单独渲染的 4K 天空和星环 `T_OrbitalSky`。在大纲中切换 `Valley | Debris` 的可见性，可单独观察陨石和天空。UE 关卡采用拉海洛白天的固定构图。
- [Blender 编辑文件](SourceArt/Valley-Debris.blend)中的 `Lahai debris` 集合有 17 颗可独立修改的主岩和一组 3,057 颗碎石。Blender 和 UE 使用动画第 1.86 秒的姿态，主岩背面按轮廓补齐。壁纸继续用 `src/stone.js` 驱动原有的三维运动。Blender 的水面是构图辅助面。

## 将光照带回三个壁纸场景

保存已编辑的关卡，在本机 MCP 会话中，从仓库根目录执行下列命令。最后两步需要本机 FFmpeg 和已安装的项目依赖。

```powershell
$cli = '.\Unreal\Valley\Tools\mcp.mjs'
node $cli run .\Unreal\Valley\Tools\bake.py
node .\Unreal\Valley\Tools\pack-light.mjs
npm run render
```

1. `bake.py` 临时换上中性材质 `M_BakeRidges` 和 `M_BakeSnowShelf`，隐藏水面、陨石和天空，分别采集四种光向下的灰度明暗。采集结束后恢复原材质、太阳角度和强度。中间图在 `.cache/ue/light`。
2. `pack-light.mjs` 用平缓湖床校准亮度，将清晨、白天、黄昏和夜晚依次写进 `src/terrain/valley-light.png` 的 RGBA 四个通道。4096 × 1280 的贴图约占 27 MiB 显存，含 mip 层，每个 WebGL 上下文各一份。
3. 壁纸复用原场景颜色和昼夜权重。采样位置由地形世界坐标和固定视点决定，超出采集范围时逐渐过渡到原着色。湖水按折射后的湖床位置采光。使用新贴图后重新生成预览和桌面应用。

要改变烘焙结果，可调整中性材质或 `bake.py` 的光照角度。若调整光向，同时更新 `src/land.js` 的雪粒光向。只修改展示材质的底色会影响 UE 成片，壁纸继续使用各自的调色。采集属于固定视点下的间接制作步骤，桌面运行时只需 WebGL。

## 重建模型与镜面

从现有 Blender 地形工程生成新陨石会覆盖同名编辑文件。保留手工修改时使用第二条命令。

```powershell
node tools/render.mjs 3840 --ue-sky
.\tools\blender\run.ps1 -Script .\tools\blender\debris.py -ScriptArgs '--export-only'
```

第一条命令只导出天空。第二条读取现有编辑文件中的陨石，合并导出 `SourceArt/Debris.glb`。要从动画重新生成整个编辑文件，先用 `tools/blender/terrain.py` 生成 `.cache/blender/valley/valley.blend`，再运行 `debris.py` 并省略 `-ScriptArgs`。在 UE 内容浏览器中对相应资产执行重新导入。通过 `node $cli mirror` 导出镜像到 `SourceArt/LakeMirror.png`，重新导入 `T_LakeMirror` 可更新固定倒影。

`Tools/setup.py` 用于导入后的网格与纹理设置。`Tools/materials.py` 重建七个材质的节点图，`Tools/scene.py` 更新同名场景对象并保存关卡。重建会覆盖手动编辑过的材质和场景参数。单独出图只需运行 `capture.py`。
