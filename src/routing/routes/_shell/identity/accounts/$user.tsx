import { createFileRoute } from "@tanstack/react-router";
import { AccountDetail } from "../../../../../modules/identity/AccountDetail";

export const Route = createFileRoute("/_shell/identity/accounts/$user")({
  component: function AccountRoute() {
    return <AccountDetail name={Route.useParams().user} search={Route.useSearch()} />;
  },
});
