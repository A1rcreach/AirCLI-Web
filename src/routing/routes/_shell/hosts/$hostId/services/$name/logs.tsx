import { createFileRoute } from "@tanstack/react-router";
import { LogsView } from "../../../../../../../modules/services/LogsView";
import { parseLogSearch } from "../../../../../../../modules/services/search";

export const Route = createFileRoute("/_shell/hosts/$hostId/services/$name/logs")({
  validateSearch: parseLogSearch,
  component: function HostLogsRoute() {
    return <LogsView key={Route.useSearch().since ?? 0} since={Route.useSearch().since} />;
  },
});
