import { createFileRoute } from "@tanstack/react-router";
import { SystemSettingsPage } from "../../../../../modules/settings/SystemSettingsPage";

export const Route = createFileRoute("/_shell/governance/settings/")({
  component: function GovSettingsIndexRoute() {
    return <SystemSettingsPage />;
  },
});
