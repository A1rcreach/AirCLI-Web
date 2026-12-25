import { Activity } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

/** 单机概览与 Sentinel 实时遥测驾驶舱（/hosts/$hostId）。 */
export const hostTelemetryModule: ModuleManifest = {
  id: "host-telemetry",
  scope: "host",
  path: "/hosts/$hostId",
  titleKey: "nav.host.overview",
  descriptionKey: "module.nodes.desc",
  icon: Activity,
  requires: null,
};
