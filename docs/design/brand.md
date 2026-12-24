# AirCreach 品牌系统与加载占位

## 1. 品牌视觉语言
- 品牌母题源自 AirCreach 极光视觉板：**黑曜石精密仪表盘 + 极光光学边缘 + 四角星/轨道动态标志**。
- 90/10 原则：90% 工作区保持极干净的中性黑曜石（或晨曦冷白）阶梯，品牌极光色（`Aurora #3828FF`、`Nebula #6A4CFF`、`Indigo #2D58FF`、`Frost #9FD8FF`）聚焦于舞台背景、选中态、1px 光学发丝边与核心数据流。

## 2. 双态标志与字标（`src/brand/`）
全部组件为纯 React SVG，100% 消费 `--brand-*` CSS 语义令牌，零硬编码色值，零 `theme/` 与 `settings/` 依赖：
- **展示态 BrandOrbitMark**：倾斜星轨椭圆 + 中心细长四角星 + 轨道左缘微星，用于登录舞台与品牌门面。
- **实用态 `BrandMark`**：极简几何 A + 轨道 + 四角星，16–32px 锐利清晰，支持 `mono` 单色模式。
- **字标 `BrandWordmark`**：手工矢量重绘的宽字距无衬线大写 `AIRCREACH`，修正 E 字形细节。

## 3. 品牌加载器与骨架屏（`src/primitive/loading/`）
均响应主题令牌与 `prefers-reduced-motion`：
- **`BrandLoader`**：电影感品牌加载器，纯 SVG 极光星芒几何 + 轨道描线 + 四角星呼吸光晕，颜色全部由 `--brand-*` 主题令牌驱动。只用于应用初次启动（`boot`）、登录 / 鉴权门控（`auth-gate`）与未知目标整页路由切换（`route-unknown`），支持 `stage` / `compact` 尺寸与延迟显现（`delayMs`）防闪烁；严禁放进卡片、列表、表格或常规业务详情页。
- **`Skeleton` 系列**：卡片、列表、表格、KPI、主机网格与遥测图表等几何可预测区域的加载占位，按目标布局绘制。
