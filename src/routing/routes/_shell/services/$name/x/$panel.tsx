import { createFileRoute } from "@tanstack/react-router";
import { PanelPage } from "../../../../../../modules/services/PanelPage";

export const Route = createFileRoute("/_shell/services/$name/x/$panel")({
  component: function PanelRoute() {
    return <PanelPage panel={Route.useParams().panel} />;
  },
});
