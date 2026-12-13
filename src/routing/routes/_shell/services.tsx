import { createFileRoute } from "@tanstack/react-router";
import { PlannedPage } from "../../../modules/PlannedPage";
import { servicesModule } from "../../../modules/services/manifest";

export const Route = createFileRoute("/_shell/services")({
  component: () => <PlannedPage module={servicesModule} />,
});
