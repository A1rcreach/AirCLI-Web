import { createFileRoute, Outlet } from "@tanstack/react-router";
import { SitesPage } from "../../../modules/sites/SitesPage";
import { parseSiteSearch } from "../../../modules/sites/model";

export const Route = createFileRoute("/_shell/sites")({
  validateSearch: parseSiteSearch,
  component: function SitesRoute() {
    return <SitesPage search={Route.useSearch()} detail={<Outlet />} />;
  },
});
