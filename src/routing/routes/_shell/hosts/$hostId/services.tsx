import { createFileRoute, Outlet } from "@tanstack/react-router";
import { SharedLayoutGroup } from "../../../../../primitive/shared-element";
import { parseServiceSearch } from "../../../../../modules/services/search";
import { ServicesWorkbench } from "../../../../../modules/services/ServicesWorkbench";

export const Route = createFileRoute("/_shell/hosts/$hostId/services")({
  validateSearch: parseServiceSearch,
  component: function HostServicesLayoutRoute() {
    const search = Route.useSearch();
    return (
      <SharedLayoutGroup id="services">
        <ServicesWorkbench search={search}>
          <Outlet />
        </ServicesWorkbench>
      </SharedLayoutGroup>
    );
  },
});
