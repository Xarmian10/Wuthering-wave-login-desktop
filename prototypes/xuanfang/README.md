# 玄方原生渲染对照实验

从仓库根目录运行。两个独立的 Windows x64 原型共用同一台相机、同一组纹理、同一份 FXC 着色器字节码和同一个 Win32 调度循环。[实验结论与逐轮结果](./RESULTS.md)

## 构建

本机使用 VS 2022 Community（MSVC 14.44、Windows SDK 10.0.28000）、PowerShell 7、Python、Node.js 24、已安装的仓库 npm 依赖及 Chrome。路径不同可调整编译脚本的 vcvars64.bat 和 MSBuild 路径，Chrome 支持 CHROME 环境变量。首次准备 bgfx、bx、bimg、DiligentCore 和 NuGet 运行库需要联网。后续使用本地缓存时可跳过前两行。

```powershell
pwsh -NoProfile -File prototypes/xuanfang/bgfx/dependencies.ps1 -Download
pwsh -NoProfile -File prototypes/xuanfang/diligent/fetch.ps1
node prototypes/xuanfang/bake.mjs
.\prototypes\xuanfang\compile.cmd
.\prototypes\xuanfang\bgfx\build.cmd
.\prototypes\xuanfang\bgfx\build.cmd small
pwsh -NoProfile -File prototypes/xuanfang/diligent/build.ps1
```

- [bgfx](https://github.com/bkaradzic/bgfx) 的编译脚本取上游 master。实验使用 API 178、v14 着色器头，适配器会提示后续 API 变更。bx、bimg 和 bgfx 需要使用同时期源码。保留本机 `.cache/xuanbench/bgfx` 可按本次版本构建。
- [Diligent Engine](https://github.com/DiligentGraphics/DiligentCore/tree/v2.5.6) 使用 v2.5.6 头文件和 [官方 NuGet](https://www.nuget.org/packages/DiligentGraphics.DiligentEngine.Core/2.5.6) 中的 x64 Release DLL，适配代码与 bgfx 的宿主都用 MSVC /O2 /MT。
- 共用资源在 `.cache/xuanbench/bin/assets`。浏览器只在烘焙阶段运行。固定玄方夜晚，取水面黑白两遍的覆盖率作为边缘遮罩。倒影沿用原镜像相机，保留 OpenGL 采样行序。实时水体从 [原水面材质](../../src/xuanWater.js) 移植，详见 [scene.hlsl](./common/scene.hlsl)。
- 两个程序均采用一个全屏三角形，一帧一次绘制。背景使用一次性四采样烘焙，运行时无 MSAA。纹理为单层 RGBA8，波纹、噪声、岩层采用重复寻址，其他纹理使用边缘钳制。动态光效与少量粒子为简化实现。固定夜间、固定视角，主要考察分层合成负载。

## 预览与采样

直接启动 `.cache/xuanbench/bin/xuan-bgfx.exe` 或 `xuan-diligent.exe`，按 Esc 关闭。保留同目录的 assets 和 Diligent DLL。预览模式可见，测试模式在目标屏工作区底部放置临时背景窗口，退出时释放。原型不写自启、壁纸配置或系统电源设置。

```powershell
.\.cache\xuanbench\bin\xuan-bgfx.exe --capture .cache/xuanbench/a.bmp 1.86
.\.cache\xuanbench\bin\xuan-diligent.exe --capture .cache/xuanbench/b.bmp 1.86
pwsh -NoProfile -File prototypes/xuanfang/run.ps1 -MonitorX -2560 -OutputDir .cache/xuanbench/review
node prototypes/xuanfang/summarize.mjs .cache/xuanbench/review
pwsh -NoProfile -File prototypes/xuanfang/run.ps1 -MonitorX -2560 -SmallPools -OutputDir .cache/xuanbench/review-small
node prototypes/xuanfang/summarize.mjs .cache/xuanbench/review-small
pwsh -NoProfile -File prototypes/xuanfang/export.ps1 -Standard .cache/xuanbench/review -Small .cache/xuanbench/review-small
```

导出脚本会将两组原始记录、独立预览程序、素材和许可放进 `outputs/Xuanfang-AB`，并从这份程序重新采集两个时刻的画面，生成本地 `compare.html`。

`MonitorX` 是 Windows 桌面物理坐标，选择包含 (x,0) 的屏幕，默认 0。每次选择新的输出目录。标准顺序为 ABBA BAAB，缩小 bgfx 缓冲区的补充组为 ABBA。每轮独立进程，预热 10 秒，采样 30 秒，默认 30 FPS。切换到其他应用不会让原型主动停绘。请在相同供电、温度和屏幕布局下比较。

每轮输出 `run.csv` 进程时间与整机归一化 CPU，`frames.csv` 逐帧提交时刻与 draw 调用耗时，`samples.csv` 外部观察器约每半秒读取的 Windows 性能计数器。汇总脚本只取正式窗口内的样本，按首尾 3D 引擎累计运行时间增量除以实际采样时长计算 GPU 忙碌率。工作集和显存按采样均值，P95/P99 按逐帧提交间隔计算。汇总行的帧数、跳帧数、采样数及采样时长为累计值，最大间隔取最大值，其他指标为轮均值。
