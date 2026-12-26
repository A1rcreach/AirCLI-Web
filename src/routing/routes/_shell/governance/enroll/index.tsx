import { createFileRoute } from "@tanstack/react-router";
import { NodesPage } from "../../../../../modules/fleet/NodesPage";

export const Route = createFileRoute("/_shell/governance/enroll/")({
  component: NodesPage,
});
