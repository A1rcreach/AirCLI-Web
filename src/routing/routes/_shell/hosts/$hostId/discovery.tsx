import { createFileRoute } from "@tanstack/react-router";
import { MonitoringPage } from "../../../../../modules/monitoring/MonitoringPage";
import { DISCOVERY_VIEWS, type DiscoveryView, type MonitorSearch } from "../../../../../modules/monitoring/search";
import { includesLiteral } from "../../../../../primitive/includes-literal";

const isView = (v: unknown): v is DiscoveryView => includesLiteral(DISCOVERY_VIEWS, v);

export const Route = createFileRoute("/_shell/hosts/$hostId/discovery")({
  validateSearch: (s: Record<string, unknown>): MonitorSearch => ({
    view: isView(s.view) && s.view !== "findings" ? s.view : undefined,
    state: s.state === "all" ? "all" : undefined,
    kind: typeof s.kind === "string" ? s.kind : undefined,
    q: typeof s.q === "string" ? s.q : undefined,
  }),
  component: function HostDiscoveryRoute() {
    return <MonitoringPage search={Route.useSearch()} />;
  },
});
