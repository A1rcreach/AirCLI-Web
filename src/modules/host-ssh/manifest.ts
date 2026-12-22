import { KeyRound } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const hostSSHModule: ModuleManifest = {
  id: "host-ssh",
  scope: "host",
  path: "/hosts/$hostId/ssh",
  titleKey: "module.hostSsh",
  descriptionKey: "module.hostSsh.desc",
  icon: KeyRound,
  group: "system",
  requires: "sshkey.list",
};
