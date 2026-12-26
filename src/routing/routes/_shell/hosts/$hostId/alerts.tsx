import { createFileRoute } from "@tanstack/react-router";
import { ServiceAlertsPage } from "../../../../../modules/service-alerts/ServiceAlertsPage";

export const Route = createFileRoute("/_shell/hosts/$hostId/alerts")({
  component: ServiceAlertsPage,
});
