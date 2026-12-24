import { createFileRoute } from "@tanstack/react-router";
import { AccountSettingsPage } from "../../../../../modules/account/AccountSettingsPage";

export const Route = createFileRoute("/_shell/account/settings/$category")({
  component: function AccountSettingsCategoryRoute() {
    const { category } = Route.useParams();
    return <AccountSettingsPage category={category} />;
  },
});
