import { createFileRoute } from "@tanstack/react-router";
import { PlannedPage } from "../../../../modules/PlannedPage";
import { settingsModule } from "../../../../modules/settings/manifest";

export const Route = createFileRoute("/_shell/settings/$category")({
  component: () => <PlannedPage module={settingsModule} />,
});
