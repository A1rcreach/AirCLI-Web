import { createFileRoute } from "@tanstack/react-router";
import { AccountDetail } from "../../../../../modules/identity/AccountDetail";

export const Route = createFileRoute("/_shell/identity/accounts/$account")({
  component: function AccountRoute() {
    return <AccountDetail name={Route.useParams().account} search={Route.useSearch()} />;
  },
});
