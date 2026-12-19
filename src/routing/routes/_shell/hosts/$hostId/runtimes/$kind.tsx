import { createFileRoute } from "@tanstack/react-router";
import { RuntimesPage } from "../../../../../../modules/runtimes/RuntimesPage";

export const Route = createFileRoute("/_shell/hosts/$hostId/runtimes/$kind")({
  component: function HostRuntimeRoute() {
    const { kind } = Route.useParams();
    return <RuntimesPage kind={kind} />;
  },
});
