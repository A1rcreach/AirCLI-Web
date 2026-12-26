import { createFileRoute } from "@tanstack/react-router";
import { DiscoveryPage } from "../../../../../modules/discovery/DiscoveryPage";
import { DISCOVERY_VIEWS, type DiscoveryView, type MonitorSearch } from "../../../../../modules/discovery/search";
import { includesLiteral } from "../../../../../primitive/includes-literal";

const isView = (v: unknown): v is DiscoveryView => includesLiteral(DISCOVERY_VIEWS, v);

export const Route = createFileRoute("/_shell/hosts/$hostId/discovery")({
  validateSearch: (s: Record<string, unknown>): MonitorSearch => ({
    view: isView(s.view) && s.view !== "findings" ? s.view : undefined,
    state: s.state === "all" ? "all" : undefined,
    severity: s.severity === "warning" || s.severity === "info" ? s.severity : undefined,
    kind: typeof s.kind === "string" && s.kind.trim() ? s.kind.trim() : undefined,
    root: typeof s.root === "string" && s.root.trim() ? s.root.trim() : undefined,
    q: typeof s.q === "string" && s.q.trim() ? s.q.trim() : undefined,
    focus: typeof s.focus === "string" && s.focus.trim() ? s.focus.trim() : undefined,
  }),
  component: function HostDiscoveryRoute() {
    return <DiscoveryPage search={Route.useSearch()} />;
  },
});
