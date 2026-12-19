import { ShieldCheck } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const certificatesModule: ModuleManifest = {
  id: "certificates",
  scope: "host",
  path: "/hosts/$hostId/sites/certificates",
  titleKey: "module.certificates",
  descriptionKey: "module.certificates.desc",
  icon: ShieldCheck,
  group: "edge",
  requires: "cert.list",
};
