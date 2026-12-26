/** 主机发现页的视图枚举与搜索参数类型：只被路由静态引用，保持零运行时依赖。 */

import type { ItemCategory } from "./source";

/** 发现页的视图：默认看发现；items = 目录归属，docker = Docker 自动发现，topology = 空间拓扑，roots = 服务根 */
export const DISCOVERY_VIEWS = ["findings", "items", "docker", "topology", "roots"] as const;
export type DiscoveryView = (typeof DISCOVERY_VIEWS)[number];

export interface MonitorSearch {
  view?: Exclude<DiscoveryView, "findings">;
  /** 默认只看未解决；all = 含已解决 */
  state?: "all";
  severity?: "warning" | "info";
  kind?: string;
  /** 条目分类，默认 service */
  category?: Exclude<ItemCategory, "service">;
  /** 只看一个服务根 */
  root?: string;
  q?: string;
  /** 空间拓扑视图下的当前聚焦节点 ID（如 node:hub-1、service:web） */
  focus?: string;
}
