import { createFileRoute } from "@tanstack/react-router";
import { NodeDetail } from "../../../../../modules/nodes/NodeDetail";

export const Route = createFileRoute("/_shell/hosts/$hostId/")({
  component: function HostOverviewRoute() {
    const { hostId } = Route.useParams();
    return <NodeDetail key={hostId} id={hostId} />;
  },
});
