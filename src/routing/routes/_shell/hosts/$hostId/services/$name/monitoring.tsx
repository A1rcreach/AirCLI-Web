import { createFileRoute } from "@tanstack/react-router";
import { ServiceMonitoringPage } from "../../../../../../../modules/services/ServiceMonitoringPage";

export const Route = createFileRoute("/_shell/hosts/$hostId/services/$name/monitoring")({
  component: ServiceMonitoringPage,
});
