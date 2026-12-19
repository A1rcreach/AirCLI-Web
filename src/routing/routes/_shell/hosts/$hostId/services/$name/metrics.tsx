import { createFileRoute } from "@tanstack/react-router";
import { MetricsView } from "../../../../../../../modules/services/MetricsView";

export const Route = createFileRoute("/_shell/hosts/$hostId/services/$name/metrics")({
  component: MetricsView,
});
