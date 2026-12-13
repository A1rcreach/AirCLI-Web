import { createFileRoute } from "@tanstack/react-router";
import { FactoryNotice } from "../../../modules/identity/FactoryNotice";
import { PlannedPage } from "../../../modules/PlannedPage";
import { notificationsModule } from "../../../modules/notifications/manifest";

export const Route = createFileRoute("/_shell/notifications")({
  component: () => <PlannedPage module={notificationsModule} notice={<FactoryNotice placement="inbox" />} />,
});
