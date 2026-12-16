# AirCreach 网页前端设计文档（第一阶段）

状态：设计已完成。用户在 2026-12-13 授权：总计划（服务抽象计划 §5.6）和本文完成后，前端第一阶段自动开工，不再等批准（decisions.md 第 17 条）。标志方向三（Prism A）已定稿（第 18 条）。权限消费模块已定稿并实现（platform.md 第 7 节，决定 19）。目前没有待确认项（open-questions.md）。

## 前提（已定）

- 技术栈：React 19 + TypeScript（严格模式）+ Vite + Radix + Tailwind v4。构建产物 `dist/` 嵌入 Go 二进制，由控制服务提供。
- 网页与 CLI 地位相同，都是控制服务的客户端；权限跟账号走，不跟入口走。
- 插件（设计稿，后端没有实现，网页暂不做，决定 48）：沙箱 iframe，能力按开发者声明、安装者逐项授予的权限清单生效，包签名并绑定签名者，接口契约用指纹校验。
- 品牌 AirCreach（字标小写 aircreach），航迹配色 `#3dd6e6` / `#0a7584` / `#ffc9a8`，字体全部内置：Sora / IBM Plex Sans / JetBrains Mono / Noto Sans SC / 得意黑（brand.md 第 5 节）。路由用 TanStack Router + 浏览器 history。
- 布局用 app-shell：外框固定，区域独立滚动，body 不滚。
- 确认分两档，只用于网页：高危按住确认，普通写点击加确认气泡。CLI 统一 Y/N。只读模式只对网页生效。

## 文档目录

| 文件 | 内容 |
| --- | --- |
| [brand.md](brand.md) | 品牌识别：品牌色、标志、字标、母题（已有） |
| [dark-theme.md](dark-theme.md) | 暗色主题的调研依据、毛玻璃与光晕参数、对比度表（已有） |
| [tokens.md](tokens.md) | 设计 token 全集：色阶与语义色、亮暗主题、字体层级、间距、圆角、阴影光晕、z-index、动效、断点 |
| [app-shell.md](app-shell.md) | 外框规范：侧栏、顶栏、主区、详情面板、状态栏；尺寸、独立滚动、响应式、键盘与命令面板 |
| [pages.md](pages.md) | 第一阶段页面清单与每页信息结构、导航分组、路由树与 app-shell 区域映射 |
| [components.md](components.md) | 基础 / 复合 / 业务三层组件划分、目录结构、编码约束 |
| [access-ui.md](access-ui.md) | 权限模型在界面上的体现：角色展示、不可用原因、两档确认、只读模式、审计入口、explain |
| [platform.md](platform.md) | 可访问性、国际化（中 / 英）、插件 iframe 边界与权限、构建与嵌入、路由层、配置注册表与设置面板 |
| [decisions.md](decisions.md) | 本轮自定的设计决定（决定 / 理由 / 替代方案） |
| [open-questions.md](open-questions.md) | 待确认：需要拍板的点 |

仓库外的来源（aircli-notes/）：plan-service-abstraction.md §5.6.1–5.6.4（路由、配置注册表与用户设置、预置模板更新提示、插件权限与安全，定稿）；research-frontend-settings.md、research-plugin-permissions.md（调研）；research-frontend-permissions.md（权限消费模块，定稿）。

## 自查方式

- `npm run dev` 后打开 `/showcase`（设计样张），切换深色 / 浅色 / 玻璃检查 token 与组件。
- `npm run check`：类型检查、lint、组件测试、构建。
- `npm run contract:sync [-- <后端提交>]`：从 `../AirCLI-CTL` 的提交（默认 HEAD）复制生成的 `contract.ts` 到 `src/contract/`；构建产物根目录的 `contract-fingerprint.txt` 就是它的指纹。
- `npm run build && npm run shots`：无头浏览器截图并断言“body 不滚、外框不动、主区独立滚动”，图片写到仓库外的 `/workspace/aircli-web-shots/`。
