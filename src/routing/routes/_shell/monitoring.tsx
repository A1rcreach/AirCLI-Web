import { createFileRoute } from "@tanstack/react-router";
import { MonitoringPage } from "../../../modules/monitoring/MonitoringPage";
import { parseMonitorSearch } from "../../../modules/monitoring/model";

export const Route = createFileRoute("/_shell/monitoring")({
  validateSearch: parseMonitorSearch,
  component: function MonitoringRoute() {
    return <MonitoringPage search={Route.useSearch()} />;
  },
});
