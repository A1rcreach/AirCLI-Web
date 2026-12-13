import { createFileRoute } from "@tanstack/react-router";
import { PlannedPage } from "../../../modules/PlannedPage";
import { monitoringModule } from "../../../modules/monitoring/manifest";

export const Route = createFileRoute("/_shell/monitoring")({
  component: () => <PlannedPage module={monitoringModule} />,
});
