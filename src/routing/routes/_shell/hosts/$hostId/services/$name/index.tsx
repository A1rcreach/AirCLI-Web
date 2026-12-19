import { createFileRoute } from "@tanstack/react-router";
import { ServiceOverview } from "../../../../../../../modules/services/ServiceOverview";

export const Route = createFileRoute("/_shell/hosts/$hostId/services/$name/")({
  component: ServiceOverview,
});
