import { createFileRoute } from "@tanstack/react-router";
import { NodeDetail } from "../../../../../modules/host-telemetry/public";

export const Route = createFileRoute("/_shell/hosts/$hostId/")({
  component: function HostOverviewRoute() {
    const { hostId } = Route.useParams();
    return <NodeDetail key={hostId} id={hostId} />;
  },
});
