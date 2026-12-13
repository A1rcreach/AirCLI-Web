import { createFileRoute } from "@tanstack/react-router";
import { PlannedPage } from "../../../../modules/PlannedPage";
import { runtimesModule } from "../../../../modules/runtimes/manifest";

export const Route = createFileRoute("/_shell/runtimes/$kind")({
  component: () => <PlannedPage module={runtimesModule} />,
});
