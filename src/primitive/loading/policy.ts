/**
 * 加载态呈现选型规范（Loading Presentation Policy）：
 * - 可预测几何的内容域（主机卡片网格、KPI 瓷砖、遥测图表、服务列表、数据表、详情页、面板）
 *   一律使用 1:1 几何骨架屏（"skeleton"），确保加载前后零 CLS 布局跳动；
 * - 几何不可预测或全局门控阶段（应用启动、登录鉴权门控、未知目标整页路由切换）
 *   一律使用电影感品牌加载器（"brand"），绝不放进卡片、列表或表格内部。
 */

export const BRAND_LOADING_CONTEXTS = [
  "boot",
  "auth-gate",
  "route-unknown",
] as const;

export const SKELETON_LOADING_CONTEXTS = [
  "host-grid",
  "kpi-grid",
  "telemetry-charts",
  "service-list",
  "resource-table",
  "detail-page",
  "panel",
] as const;

export type BrandLoadingContext = (typeof BRAND_LOADING_CONTEXTS)[number];
export type SkeletonLoadingContext = (typeof SKELETON_LOADING_CONTEXTS)[number];
export type LoadingContextKind = BrandLoadingContext | SkeletonLoadingContext;
export type LoadingPresentation = "brand" | "skeleton";

const BRAND_CONTEXT_SET: ReadonlySet<string> = new Set(BRAND_LOADING_CONTEXTS);

/** 按加载上下文返回唯一合法的加载态呈现原语："brand" 或 "skeleton"。 */
export function resolveLoadingPresentation(context: LoadingContextKind): LoadingPresentation {
  return BRAND_CONTEXT_SET.has(context) ? "brand" : "skeleton";
}
