/**
 * 本机持久化键名唯一注册表。
 * 所有写入浏览器 localStorage 的键必须在此登记，且统一使用 `aircli.` 前缀；
 * 动态键（如各分栏宽度）只能经这里的工厂函数拼出，保证前缀受控。
 */

export const STORAGE_PREFIX = "aircli." as const;

export type StorageKey = `${typeof STORAGE_PREFIX}${string}`;

export const STORAGE_KEYS = {
  /** 设置快照本地缓存（仅用于首屏外观与离线回显） */
  settingsCache: "aircli.settings.cache",
  /** 导航固定收藏 */
  navPinned: "aircli.nav.pinned",
  /** 导航最近访问 */
  navRecent: "aircli.nav.recent",
  /** 主机选择器收藏置顶列表 */
  hostFavorites: "aircli.hosts.favorites",
  /** 声景交互反馈开关 */
  soundscapeEnabled: "aircli.soundscape.enabled",
  /** 性能 HUD 与自适应降级偏好 */
  perfPrefs: "aircli.perf.prefs.v1",
  /** 当前选中的目标节点作用域（sessionStorage） */
  nodeScope: "aircli.node_scope",
  /** 性能诊断 JSON 快照本机持久化 */
  perfSnapshot: "aircli.perf.snapshot.v1",
  /** 独立看板布局偏好 */
  dashboardPrefs: "aircli.dashboard.prefs.v1",
  /** 服务主从分栏目录收起状态 */
  servicesMasterCollapsed: "aircli.split.services-master.collapsed",
  /** 全局主机态势墙视图偏好（卡片网格 / 高密度列表） */
  overviewHostView: "aircli.overview.host-view",
  /** 首页地理态势图维度偏好（2D 光学地图 / 3D 地球仪） */
  overviewMapMode: "aircli.overview.map-mode",
  /** 顶栏外观快速偏好（主题、界面密度、动效偏好、语言本地持久化） */
  appearancePrefs: "aircli.appearance.prefs.v1",
  /** 主题实验工作台的本地预览覆盖（按主题分桶，只在当前浏览器生效） */
  themeLabPreview: "aircli.theme_lab.preview.v1",
  /** 主题实验工作台的拖拽停放锚点 */
  themeLabPlacement: "aircli.theme_lab.placement.v1",
  /** 主题实验工作台的命名快照预设 */
  themeLabSnapshots: "aircli.theme_lab.snapshots.v1",
  /** 主题实验工作台的界面偏好（停靠模式与折叠态） */
  themeLabUiPrefs: "aircli.theme_lab.ui.v1",
} as const satisfies Record<string, StorageKey>;

export const SPLIT_STORAGE_PREFIX = "aircli.split." as const satisfies StorageKey;

/** 可缩放分栏宽度的动态键 */
export function splitSizeKey(paneId: string): StorageKey {
  return `${SPLIT_STORAGE_PREFIX}${paneId}`;
}
