import { createFileRoute } from "@tanstack/react-router";
import { PanelPage } from "../../../../../../../../modules/services/PanelPage";

export const Route = createFileRoute("/_shell/hosts/$hostId/services/$name/x/$panel")({
  component: function HostPanelRoute() {
    return <PanelPage panel={Route.useParams().panel} />;
  },
});
