import { createFileRoute } from "@tanstack/react-router";
import { SyncJobDetail } from "../../../../../modules/nodes/SyncJobDetail";

export const Route = createFileRoute("/_shell/nodes/sync/$id")({
  component: function SyncJobRoute() {
    const { id } = Route.useParams();
    return <SyncJobDetail key={id} id={id} />;
  },
});
