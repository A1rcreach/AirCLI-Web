import { createFileRoute } from "@tanstack/react-router";
import { PlannedPage } from "../../../modules/PlannedPage";
import { systemModule } from "../../../modules/system/manifest";

export const Route = createFileRoute("/_shell/system")({
  component: () => <PlannedPage module={systemModule} />,
});
