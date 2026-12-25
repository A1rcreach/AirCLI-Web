import { Network } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

/** 联邦节点名录、Hub 状态、加入令牌与接入向导（/governance/enroll）。 */
export const fleetModule: ModuleManifest = {
  id: "fleet",
  scope: "governance",
  path: "/governance/enroll",
  titleKey: "module.nodes",
  descriptionKey: "module.nodes.desc",
  icon: Network,
  requires: "node.list",
};
