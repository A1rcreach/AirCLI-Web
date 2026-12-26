import { ArrowLeftRight } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

/** 单机跨机同步与恢复任务（/hosts/$hostId/sync、/hosts/$hostId/restore）。 */
export const syncRestoreModule: ModuleManifest = {
  id: "sync-restore",
  scope: "host",
  path: "/hosts/$hostId/sync",
  titleKey: "nav.host.sync",
  descriptionKey: "module.nodes.desc",
  icon: ArrowLeftRight,
  requires: "node.sync.list",
};
