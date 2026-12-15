import { createFileRoute, Outlet } from "@tanstack/react-router";
import { TokensView } from "../../../../modules/identity/TokensView";
import { parseTokenSearch } from "../../../../modules/identity/model";

export const Route = createFileRoute("/_shell/identity/tokens")({
  validateSearch: parseTokenSearch,
  component: function TokensRoute() {
    return <TokensView kind={Route.useSearch().kind ?? "client"} detail={<Outlet />} />;
  },
});
