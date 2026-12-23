import { BellRing } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const alertDeliveryModule: ModuleManifest = {
  id: "alert-delivery",
  scope: "governance",
  path: "/governance/alert-delivery",
  titleKey: "module.alertDelivery",
  descriptionKey: "module.alertDelivery.desc",
  icon: BellRing,
  requires: "notify.pipeline.status",
};
