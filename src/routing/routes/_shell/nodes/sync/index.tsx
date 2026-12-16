import { createFileRoute } from "@tanstack/react-router";
import { SyncJobsPage } from "../../../../../modules/nodes/SyncJobsPage";

export const Route = createFileRoute("/_shell/nodes/sync/")({
  component: SyncJobsPage,
});
