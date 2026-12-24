# AirCreach 三维品牌标志

当前主稿是 [光之航迹](light-trail/README.md)。网页实际引用的静态资源在 `src/assets/brand/`。

旧研究已归档，只作对照：

- [brand-v1](archive/brand-v1/)：第一版立体飘带
- [horizon](archive/horizon/README.md)：玻璃主标重做稿
- [meridian](archive/meridian/README.md)：Folded Horizon 研究稿

## 当前主稿

- 工程：`light-trail/AirCreach - Light Trail.blend`
- 主视图、独立主标、斜侧图、动画关键帧：`light-trail/AirCreach*.png`
- 动态预览：`light-trail/deliverables/AirCreach-Light-Trail-preview.mp4`

打开与重建步骤见 [light-trail/README.md](light-trail/README.md)。

## 网页现用素材

前端继续使用已发布文件，不直接读取 `brand-kit`：

```tsx
import logo from "./assets/brand/aircreach-brand-transparent.png";

export function BrandLogo() {
  return <img src={logo} alt="AirCreach" className="h-16 w-auto" />;
}
```

Horizon 的网页稿在 `src/assets/brand/horizon/`。