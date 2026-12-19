import { createFileRoute, Outlet } from "@tanstack/react-router";
import { SitesPage } from "../../../../../modules/sites/SitesPage";
import { parseSiteSearch } from "../../../../../modules/sites/search";

export const Route = createFileRoute("/_shell/hosts/$hostId/sites")({
  validateSearch: parseSiteSearch,
  component: function HostSitesRoute() {
    return <SitesPage search={Route.useSearch()} detail={<Outlet />} />;
  },
});
