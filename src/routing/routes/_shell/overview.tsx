import { createFileRoute } from "@tanstack/react-router";
import { PlannedPage } from "../../../modules/PlannedPage";
import { overviewModule } from "../../../modules/overview/manifest";

export const Route = createFileRoute("/_shell/overview")({
  component: () => <PlannedPage module={overviewModule} />,
});
