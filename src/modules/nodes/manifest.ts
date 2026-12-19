import { Network } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const nodesModule: ModuleManifest = {
  id: "nodes",
  scope: "governance",
  path: "/governance/enroll",
  titleKey: "module.nodes",
  descriptionKey: "module.nodes.desc",
  icon: Network,
  group: "operate",
  requires: "node.list",
};
