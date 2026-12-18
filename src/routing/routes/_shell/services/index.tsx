import { createFileRoute } from "@tanstack/react-router";
import { ServicesPage } from "../../../../modules/services/ServicesPage";
import { parseServiceSearch } from "../../../../modules/services/model";

export const Route = createFileRoute("/_shell/services/")({
  validateSearch: parseServiceSearch,
  component: function ServicesIndexRoute() {
    return <ServicesPage search={Route.useSearch()} />;
  },
});
