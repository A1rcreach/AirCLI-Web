import { createFileRoute } from "@tanstack/react-router";
import { RestoreJobsPage } from "../../../../../../modules/sync-restore/RestoreJobsPage";

export const Route = createFileRoute("/_shell/hosts/$hostId/restore/")({
  component: RestoreJobsPage,
});
