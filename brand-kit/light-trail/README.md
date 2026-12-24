# AirCreach · 光之航迹

以参考图的主标为基准，重建 A 的弯折、双回环和穿越的航迹。原创集中在玻璃剖面、空间深度和动态。工程包含独立字标和光学摄影棚，无需加载外部素材。

[Blender 工程](AirCreach%20-%20Light%20Trail.blend) · [主视图](AirCreach.png) · [独立主标](AirCreach%20-%20Symbol.png) · [斜侧图](AirCreach%20-%20Oblique.png) · [动画关键帧](AirCreach%20-%20Motion.png) · [动态预览](deliverables/AirCreach-Light-Trail-preview.mp4)

## 打开与编辑

- 用 Blender 5.3.1 打开工程。默认以相机实体视图停在第 121 帧，方便编辑几何。按 F12 查看带折射和合成的成图。若本机没有可用的 Cycles GPU，请把渲染设备切换为 CPU。
- 空格播放。时间轴 1–240 帧，30 fps，正好 8 秒。第 121 帧对应参考图，第 241 帧与第 1 帧闭合。修改器 **Airflow · 8 second loop** 的 **Motion Strength** 可调，设为 0 会冻结该部件的几何。
- 集合 01 的四个闭合实体分别是 A、半扭转双回环、前侧薄翼和右下折面。编辑母网格形状时，可关闭集合 02 检查轮廓。它的棱边反光丝有同样的形变参数，改变网格拓扑后需要重新匹配。
- 集合 03 管理星点及远航迹。星点绑定在前侧薄翼的交会位置。若改变该网格的顶点顺序，需重新指定绑定的顶点。
- 集合 04–06 为独立的布光和背景。蓝紫层次主要来自反射板、透射光幕和玻璃光程。玻璃主体无自发光，材质有一小部分直接透过分量，用于保留重叠透面的可读性。
- 集合 07 为逐字制作的 **AIRCREACH**、独立的 **BEYOND EVERY HORIZON** 和反射卡。集合 08 包含三个相机。独立图形和斜侧审阅可使用相机 02、03，画面比例设为 2∶1，并关闭字标与远航迹的渲染可见性。

## 审阅

| 文件 | 内容 |
| --- | --- |
| [02-white.png](studies/02-white.png) | 去除颜色、星点、字标、辉光后的正视白模 |
| [03-depth.png](studies/03-depth.png) | 斜侧白模，查看分层、剖面和扭转 |
| [04-monochrome.png](studies/04-monochrome.png) | 无色玻璃与暗场布光 |
| [05-glass.png](studies/05-glass.png) | 蓝紫光色的玻璃本体，无星点与字标 |
| [正视轮廓叠图](validation/front_overlay_reference.png) | 同一 1672 × 654 正交画幅的轮廓对照 |
| [与原图对照](validation/Comparison.png) | 原图上半幅和 Blender 成图 |
| [轮廓数据](validation/front_mask_validation.json) · [明暗数据](validation/light.json) | 正视投影和显示亮度对照 |
| [几何检查](validation/geometry.json) · [动画检查](validation/motion.json) | 闭合、穿模、星点绑定和循环接缝 |

轮廓对照使用人工描绘的参考遮罩，包含暗透面，排除星点、辉光、远航迹和文字。它只度量正视投影。厚度、错层和背面的拓扑是从单张图出发完成的三维设计。双回环以实体半扭转表现莫比乌斯寓意。

## 重建

直接使用 `.blend` 即可。源码用于重建样条边界和截面。Windows 上可用 Blender 5.3.1 的后台模式运行 `blender -b --factory-startup --python build.py -- final --sample 56`。其余模式为 `save`、`clay`、`bw`、`detail`、`poses` 和 `check`。Pillow 脚本 `validate.py` 与 `review.py` 生成对照和审阅图，可通过 `--reference` 指定原始文件路径。

