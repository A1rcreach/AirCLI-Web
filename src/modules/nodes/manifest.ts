import { Network } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const nodesModule: ModuleManifest = {
  id: "nodes",
  path: "/nodes",
  titleKey: "module.nodes",
  descriptionKey: "module.nodes.desc",
  icon: Network,
  group: "operate",
  requires: "node.list",
};
