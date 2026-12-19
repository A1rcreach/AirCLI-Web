import { createFileRoute } from "@tanstack/react-router";
import { CreateServiceDialog } from "../../../../../../modules/services/CreateService";

export const Route = createFileRoute("/_shell/hosts/$hostId/services/new")({
  component: CreateServiceDialog,
});
