import { createFileRoute } from "@tanstack/react-router";
import { ServicesPage } from "../../../../../../modules/services/ServicesPage";
import { parseServiceSearch } from "../../../../../../modules/services/search";

export const Route = createFileRoute("/_shell/hosts/$hostId/services/")({
  validateSearch: parseServiceSearch,
  component: function HostServicesIndexRoute() {
    return <ServicesPage search={Route.useSearch()} />;
  },
});
