import { createFileRoute } from "@tanstack/react-router";
import { SessionsView } from "../../../../modules/identity/SessionsView";
import { parseSessionSearch } from "../../../../modules/identity/model";

export const Route = createFileRoute("/_shell/identity/sessions")({
  validateSearch: parseSessionSearch,
  component: function SessionsRoute() {
    return <SessionsView search={Route.useSearch()} />;
  },
});
