import { createFileRoute } from "@tanstack/react-router";
import { RuntimesPage } from "../../../../modules/runtimes/RuntimesPage";

export const Route = createFileRoute("/_shell/runtimes/$kind")({
  component: function RuntimeRoute() {
    const { kind } = Route.useParams();
    return <RuntimesPage kind={kind} />;
  },
});
