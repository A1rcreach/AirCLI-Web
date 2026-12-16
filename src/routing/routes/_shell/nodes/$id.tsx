import { createFileRoute } from "@tanstack/react-router";
import { NodeDetail } from "../../../../modules/nodes/NodeDetail";

export const Route = createFileRoute("/_shell/nodes/$id")({
  component: function NodeDetailRoute() {
    const { id } = Route.useParams();
    return <NodeDetail key={id} id={id} />;
  },
});
