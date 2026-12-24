import { createFileRoute } from "@tanstack/react-router";
import { SystemSettingsPage } from "../../../../../modules/settings/SystemSettingsPage";

export const Route = createFileRoute("/_shell/governance/settings/$category")({
  component: function GovSettingsCategoryRoute() {
    const { category } = Route.useParams();
    return <SystemSettingsPage category={category} />;
  },
});
