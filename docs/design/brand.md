# AirCreach 品牌系统与三级加载器

## 1. 品牌视觉语言
- 品牌母题源自 AirCreach 极光视觉板：**黑曜石精密仪表盘 + 极光光学边缘 + 四角星/轨道动态标志**。
- 90/10 原则：90% 工作区保持极干净的中性黑曜石（或晨曦冷白）阶梯，品牌极光色（`Aurora #3828FF`、`Nebula #6A4CFF`、`Indigo #2D58FF`、`Frost #9FD8FF`）聚焦于舞台背景、选中态、1px 光学发丝边与核心数据流。

## 2. 双态标志与字标（`src/brand/`）
全部组件为纯 React SVG，100% 消费 `--brand-*` CSS 语义令牌，零硬编码色值，零 `theme/` 与 `settings/` 依赖：
- **展示态 `BrandAuroraMark`**：流体极光光带 A + 倾斜轨道 + 四角星芒，用于登录舞台、启动页与大尺度空状态。
- **实用态 `BrandMark`**：极简几何 A + 轨道 + 四角星，16–32px 锐利清晰，支持 `mono` 单色模式。
- **字标 `BrandWordmark`**：手工矢量重绘的宽字距无衬线大写 `AIRCREACH`，修正 E 字形细节。

## 3. 品牌专属三级加载动画
均响应主题令牌与 `prefers-reduced-motion`（`data-state="reduced"`）：
- **L1 `BrandBootStage`**：全屏启动 / 认证 / 重连舞台（光带汇聚 → 轨道描线 → 四角星脉冲）。
- **L2 `OrbitalLoader`**：页面与区块级异步加载（双轨反向精密旋转 + 四角星呼吸，支持延迟显示防闪烁）。
- **L3 `SparkSpinner`**：按钮与行内 12–16px 四角星脉冲旋转器。
