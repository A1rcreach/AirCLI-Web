/**
 * 权限模块的界面出口：门卫、无权限页、解释卡、受权限约束的字段集与仅管理员可见包装。
 * 与运行时出口 access/index 分开，避免应用装配点经 index 把这些界面组件静态拖进首屏入口。
 */
export { NoAccessPage } from "./NoAccessPage";
export { ModuleGate } from "./ModuleGate";
export { AdminOnly } from "./AdminOnly";
export { ExplainCard } from "./ExplainCard";
export { AccessFieldset } from "./AccessFieldset";
export { useFieldsetReason } from "./fieldset-context";
