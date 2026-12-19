import { createFileRoute } from "@tanstack/react-router";
import { SyncJobsPage } from "../../../../../../../modules/nodes/SyncJobsPage";

export const Route = createFileRoute("/_shell/hosts/$hostId/system/sync/")({
  component: SyncJobsPage,
});
