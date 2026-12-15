import { createFileRoute } from "@tanstack/react-router";
import { MetricsView } from "../../../../../modules/services/MetricsView";

export const Route = createFileRoute("/_shell/services/$name/metrics")({
  component: MetricsView,
});
