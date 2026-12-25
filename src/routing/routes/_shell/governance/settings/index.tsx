import { createFileRoute } from "@tanstack/react-router";
import { PlatformSettingsPage } from "../../../../../modules/platform-settings/PlatformSettingsPage";

export const Route = createFileRoute("/_shell/governance/settings/")({
  component: function GovSettingsIndexRoute() {
    return <PlatformSettingsPage />;
  },
});
