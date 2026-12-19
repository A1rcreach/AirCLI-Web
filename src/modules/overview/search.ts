/** 全局态势墙的地址搜索参数解析：只被路由 validateSearch 静态引用，保持零运行时依赖。 */

export interface OverviewSearch {
  /** 显式停留在全部主机态势墙（单主机环境下防止 1→N 自动直达产生返回死循环） */
  view?: "all";
}

export function parseOverviewSearch(raw: Record<string, unknown>): OverviewSearch {
  return raw.view === "all" ? { view: "all" } : {};
}
