import { createFileRoute } from "@tanstack/react-router";
import { AccountSessionsPage } from "../../../../modules/account/AccountSessionsPage";

export const Route = createFileRoute("/_shell/account/sessions")({
  component: function AccountSessionsRoute() {
    return <AccountSessionsPage />;
  },
});
