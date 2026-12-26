import { createFileRoute } from "@tanstack/react-router";
import { PlatformSettingsPage } from "../../../../../modules/platform-settings/PlatformSettingsPage";

export const Route = createFileRoute("/_shell/governance/settings/$category")({
  component: function GovSettingsCategoryRoute() {
    const { category } = Route.useParams();
    return <PlatformSettingsPage category={category} />;
  },
});
