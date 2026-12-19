import { createFileRoute } from "@tanstack/react-router";
import { NotificationsPage } from "../../../../modules/notifications/NotificationsPage";

export const Route = createFileRoute("/_shell/governance/notifications")({
  component: NotificationsPage,
});
