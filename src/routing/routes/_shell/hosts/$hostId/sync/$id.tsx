import { createFileRoute } from "@tanstack/react-router";
import { SyncJobDetail } from "../../../../../../modules/sync-restore/SyncJobDetail";

export const Route = createFileRoute("/_shell/hosts/$hostId/sync/$id")({
  component: function HostSyncJobRoute() {
    const { id } = Route.useParams();
    return <SyncJobDetail key={id} id={id} />;
  },
});
