import { createFileRoute } from "@tanstack/react-router";
import { ServiceAlertsPage } from "../../../../../modules/monitoring/ServiceAlertsPage";

export const Route = createFileRoute("/_shell/hosts/$hostId/alerts")({
  component: ServiceAlertsPage,
});
