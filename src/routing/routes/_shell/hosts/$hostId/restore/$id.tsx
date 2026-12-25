import { createFileRoute } from "@tanstack/react-router";
import { RestoreJobDetail } from "../../../../../../modules/sync-restore/RestoreJobDetail";

export const Route = createFileRoute("/_shell/hosts/$hostId/restore/$id")({
  component: function HostRestoreJobRoute() {
    const { id } = Route.useParams();
    return <RestoreJobDetail key={id} id={id} />;
  },
});
