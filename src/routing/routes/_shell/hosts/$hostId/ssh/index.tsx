import { createFileRoute } from "@tanstack/react-router";
import { HostSSHPage } from "../../../../../../modules/host-ssh/HostSSHPage";

export const Route = createFileRoute("/_shell/hosts/$hostId/ssh/")({
  component: HostSSHPage,
});
