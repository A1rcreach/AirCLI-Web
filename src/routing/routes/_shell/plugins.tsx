import { createFileRoute } from "@tanstack/react-router";
import { PlannedPage } from "../../../modules/PlannedPage";
import { pluginsModule } from "../../../modules/plugins/manifest";

export const Route = createFileRoute("/_shell/plugins")({
  component: () => <PlannedPage module={pluginsModule} />,
});
