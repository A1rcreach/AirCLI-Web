import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AuditPage } from "../../../modules/audit/AuditPage";
import { parseAuditSearch } from "../../../modules/audit/search";

export const Route = createFileRoute("/_shell/audit")({
  validateSearch: parseAuditSearch,
  component: function AuditRoute() {
    return <AuditPage search={Route.useSearch()} detail={<Outlet />} />;
  },
});
