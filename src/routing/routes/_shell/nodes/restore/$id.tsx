import { createFileRoute } from "@tanstack/react-router";
import { RestoreJobDetail } from "../../../../../modules/nodes/RestoreJobDetail";

export const Route = createFileRoute("/_shell/nodes/restore/$id")({
  component: function RestoreJobRoute() {
    const { id } = Route.useParams();
    return <RestoreJobDetail key={id} id={id} />;
  },
});
