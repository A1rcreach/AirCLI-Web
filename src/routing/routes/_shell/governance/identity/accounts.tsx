import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AccountsView } from "../../../../../modules/identity/AccountsView";
import { parseAccountSearch } from "../../../../../modules/identity/search";

export const Route = createFileRoute("/_shell/governance/identity/accounts")({
  validateSearch: parseAccountSearch,
  component: function GovAccountsRoute() {
    return <AccountsView search={Route.useSearch()} detail={<Outlet />} />;
  },
});
