import { createFileRoute } from "@tanstack/react-router";
import { OverviewPage } from "../../../modules/overview/OverviewPage";
import { parseOverviewSearch } from "../../../modules/overview/search";

export const Route = createFileRoute("/_shell/overview")({
  validateSearch: parseOverviewSearch,
  component: function OverviewRoute() {
    return <OverviewPage search={Route.useSearch()} />;
  },
});
