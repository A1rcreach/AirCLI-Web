import { createFileRoute } from "@tanstack/react-router";
import { MonitoringPage } from "../../../../modules/monitoring/MonitoringPage";
import { parseMonitorSearch } from "../../../../modules/monitoring/model";

export const Route = createFileRoute("/_shell/services/discovery")({
  validateSearch: parseMonitorSearch,
  component: function DiscoveryRoute() {
    return <MonitoringPage search={Route.useSearch()} />;
  },
});
