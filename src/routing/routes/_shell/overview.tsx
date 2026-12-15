import { createFileRoute } from "@tanstack/react-router";
import { OverviewPage } from "../../../modules/overview/OverviewPage";

export const Route = createFileRoute("/_shell/overview")({
  component: OverviewPage,
});
