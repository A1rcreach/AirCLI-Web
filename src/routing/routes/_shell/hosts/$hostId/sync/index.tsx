import { createFileRoute } from "@tanstack/react-router";
import { SyncJobsPage } from "../../../../../../modules/sync-restore/SyncJobsPage";

export const Route = createFileRoute("/_shell/hosts/$hostId/sync/")({
  component: SyncJobsPage,
});
