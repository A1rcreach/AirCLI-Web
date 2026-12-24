import { createFileRoute } from "@tanstack/react-router";
import { AccountSettingsPage } from "../../../../../modules/account/AccountSettingsPage";

export const Route = createFileRoute("/_shell/account/settings/")({
  component: function AccountSettingsIndexRoute() {
    return <AccountSettingsPage />;
  },
});
