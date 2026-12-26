import { Network } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

/** 联邦节点治理：主机名录（/governance/enroll）、接入向导（/governance/enroll/setup）与加入令牌（/governance/enroll/tokens）。 */
export const fleetModule: ModuleManifest = {
  id: "fleet",
  scope: "governance",
  path: "/governance/enroll",
  titleKey: "module.nodes",
  descriptionKey: "module.nodes.desc",
  icon: Network,
  requires: "node.list",
};
