import { createFileRoute } from "@tanstack/react-router";
import { HostGroupsPage } from "../../../../../../modules/host-groups/HostGroupsPage";

export const Route = createFileRoute("/_shell/hosts/$hostId/groups/")({
  component: HostGroupsPage,
});
