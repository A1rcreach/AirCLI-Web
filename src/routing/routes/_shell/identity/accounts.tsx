import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AccountsView } from "../../../../modules/identity/AccountsView";
import { parseAccountSearch } from "../../../../modules/identity/model";

export const Route = createFileRoute("/_shell/identity/accounts")({
  validateSearch: parseAccountSearch,
  component: function AccountsRoute() {
    return <AccountsView search={Route.useSearch()} detail={<Outlet />} />;
  },
});
