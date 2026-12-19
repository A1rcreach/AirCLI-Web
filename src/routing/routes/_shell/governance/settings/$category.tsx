import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "../../../../../modules/settings/SettingsPage";
import { parseSettingsSearch } from "../../../../../modules/settings/search";

export const Route = createFileRoute("/_shell/governance/settings/$category")({
  validateSearch: parseSettingsSearch,
  component: function GovSettingsRoute() {
    const { category } = Route.useParams();
    const search = Route.useSearch();
    return <SettingsPage category={category} search={search} />;
  },
});
