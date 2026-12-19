import { createFileRoute } from "@tanstack/react-router";
import { SystemPage } from "../../../../../../modules/system/SystemPage";

export const Route = createFileRoute("/_shell/hosts/$hostId/system/")({
  component: SystemPage,
});
