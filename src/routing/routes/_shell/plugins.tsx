import { createFileRoute } from "@tanstack/react-router";
import { PluginsRoutePage } from "../../../modules/plugins/PluginsRoutePage";
import { parsePluginsSearch } from "../../../modules/plugins/search";

export const Route = createFileRoute("/_shell/plugins")({
  validateSearch: parsePluginsSearch,
  component: function PluginsRoute() {
    return <PluginsRoutePage search={Route.useSearch()} />;
  },
});
