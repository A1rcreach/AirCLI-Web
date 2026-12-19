import { createFileRoute } from "@tanstack/react-router";
import { RestoreJobDetail } from "../../../../../../../modules/nodes/RestoreJobDetail";

export const Route = createFileRoute("/_shell/hosts/$hostId/system/restore/$id")({
  component: function HostRestoreJobRoute() {
    const { id } = Route.useParams();
    return <RestoreJobDetail key={id} id={id} />;
  },
});
