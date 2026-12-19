import { createFileRoute } from "@tanstack/react-router";
import { RestoreJobsPage } from "../../../../../../../modules/nodes/RestoreJobsPage";

export const Route = createFileRoute("/_shell/hosts/$hostId/system/restore/")({
  component: RestoreJobsPage,
});
