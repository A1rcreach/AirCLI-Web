import { createFileRoute } from "@tanstack/react-router";
import { MonitoringPage } from "../../../../../modules/monitoring/MonitoringPage";
import { DISCOVERY_VIEWS, type DiscoveryView, type MonitorSearch } from "../../../../../modules/monitoring/search";

const isView = (v: unknown): v is DiscoveryView => typeof v === "string" && (DISCOVERY_VIEWS as readonly string[]).includes(v);

export const Route = createFileRoute("/_shell/hosts/$hostId/services_/discovery")({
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
