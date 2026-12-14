# 星环之海

使用 Three.js 构建的夜间环境。参考用户给出的开场、转场与停机截图，用几何体、着色器和实拍岩石材质重建。场景没有角色、游戏标志、登录控件或音频。

## 直接观看

在启用了硬件加速的 Chrome 或 Edge 中打开[拉海洛镜头示例](../../sample/Lahai-Roi.html)。页面可以离线运行。开场停留在湖面广角，点击任意位置或按 Enter，镜头穿过山顶的石缝，向后拉远后停在山包正面。

| 操作 | 效果 |
| --- | --- |
| 首次点击、轻触或 Enter | 约 4.2 秒的镜头移动 |
| R | 回到开场，可再次点击 |
| 移动指针 | 轻微视差 |
| 近景滚轮 | 调整镜头距离 |
| 近景点击可见的水面 | 激起涟漪 |
| 空格 | 暂停或继续 |
| F | 进入或退出全屏 |

浏览器不支持 WebGL 2 时，页面会在两张预渲染图之间切换。系统开启减少动态效果时，默认静止并直接切换机位，按空格可恢复环境动画。

## 从源码构建

在当前目录运行以下命令。首次安装依赖需要网络。构建脚本会生成独立的 sample/Lahai-Roi.html 文件。

```sh
npm ci
npm run build
```

## 修改场景

- src/main.js 管理播放、视差和按键。src/path.js 用三次 B 样条控制位置、俯仰角和视场角。duration 控制转场时长，clockAt 调整穿过石缝时的速度。src/focus.js 负责转场期间的短暂虚焦。
- src/outcrop.js 生成前景山包。blocks 记录特征点的参考画面位置和三维深度，bed 与 slope 控制底部坡面。src/stone.js 绘制岩石材质与悬浮碎岩。
- src/sky.js 绘制星环、星点、星云、流星和漂浮微粒。
- src/land.js 生成雪山、湖岸和起伏的网格。
- src/lake.js 使用镜像相机生成倒影，并模拟微波和点击产生的水纹。
- src/common.js 提供可重复的噪声和着色器函数。
- src/template.html 提供全屏画布与静态后备画面。poster.jpg 和 close.jpg 仅用于加载或无法创建 WebGL 上下文时显示。修改场景后可自行更换这两张图。

## 依赖与素材

Three.js 和 simplex-noise 使用 MIT 许可，许可文本见 LICENSES.txt 及生成的网页。岩石的漫反射与 OpenGL 法线贴图来自 [Poly Haven 的 Rock Boulder Dry](https://polyhaven.com/a/rock_boulder_dry)，由 Dimitrios Savva 摄影、Rico Cilliers 处理，使用 CC0 许可。其他环境几何、天空和水面由代码生成。

