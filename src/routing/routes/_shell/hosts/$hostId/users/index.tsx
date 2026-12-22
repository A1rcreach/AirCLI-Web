import { createFileRoute } from "@tanstack/react-router";
import { HostUsersPage } from "../../../../../../modules/host-users/HostUsersPage";

export const Route = createFileRoute("/_shell/hosts/$hostId/users/")({
  component: HostUsersPage,
});
