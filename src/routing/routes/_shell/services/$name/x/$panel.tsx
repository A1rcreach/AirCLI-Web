import { createFileRoute } from "@tanstack/react-router";
import { UnitPanel } from "../../../../../../modules/services/UnitPanel";

export const Route = createFileRoute("/_shell/services/$name/x/$panel")({
  component: function PanelRoute() {
    return <UnitPanel panel={Route.useParams().panel} />;
  },
});
