import { createFileRoute } from "@tanstack/react-router";
import { PlannedPage } from "../../../modules/PlannedPage";
import { sitesModule } from "../../../modules/sites/manifest";

export const Route = createFileRoute("/_shell/sites")({
  component: () => <PlannedPage module={sitesModule} />,
});
