# AirCreach · Horizon

主标采用透射玻璃材质。两条独立塑形的边界共同勾勒出 A 的拱形和尖尾。航迹以半扭转闭环穿过 A，最外侧保留一条很细的远航轨迹。交汇处的小星只保留白紫色的局部高光。字标使用重新绘制的几何线条，第一个 A 呼应主标的轮廓。

第一张参考图用于校对主标的外形、飞行轨迹和字标比例。第二张用于校对深色留白和光效。两张都是构图参考，侧面深度由本稿设计。

## 文件

| 文件 | 用途 |
| --- | --- |
| `aircreach-horizon.blend` | Blender 5.3 工程。图形、字标和摄影棚分组，各自可编辑。含正视、独立图形标、三分之四视角三台相机。 |
| `aircreach-horizon.png` | 2240 × 1260 主视觉，用于查看完整字标和玻璃光效。 |
| `aircreach-horizon-angle.png` | 三分之四视角，用于查看飘带厚度和航迹的前后关系。 |
| `aircreach-horizon-transparent.png` | 透明底独立图形标。适合叠放在深色网页背景。 |
| `aircreach-horizon.glb` | 独立三维图形。含顶点颜色和透射材质，供需要交互视角的页面使用。 |

## 网页用法

现有页面和品牌组件均保留。新素材放在 `src/assets/brand/horizon/`。使用 `aircreach-horizon.webp` 可以保留完整字标和 Blender 灯光，1600 × 900，约 57 KiB。只需要图形标时，使用带透明通道的 `aircreach-horizon-symbol.webp`，约 84 KiB。

```tsx
import horizon from "./assets/brand/horizon/aircreach-horizon.webp";

<img src={horizon} alt="AirCreach" width={1600} height={900} />
```

GLB 约 2.25 MiB，包含图形，适合在用户进入互动场景后加载。查看器需要提供环境光与支持透射的 PBR 材质。Blender 的薄膜色散、灯光和辉光属于渲染效果，GLB 的网页显示会有差异。

## 重新生成

```powershell
& "D:\App\Office\Blender 5.3\blender.exe" -b --factory-startup --python ".\brand-kit\archive\horizon\render_horizon.py"
python .\brand-kit\archive\horizon\publish_web.py
```

`publish_web.py` 依赖 Pillow。渲染脚本支持 `-- --cpu`。保存后的 Blender 工程内置字标轮廓，重开无需外部字体或贴图。
