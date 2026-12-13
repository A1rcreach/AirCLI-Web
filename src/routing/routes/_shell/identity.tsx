import { createFileRoute } from "@tanstack/react-router";
import { FactoryNotice } from "../../../modules/identity/FactoryNotice";
import { PlannedPage } from "../../../modules/PlannedPage";
import { identityModule } from "../../../modules/identity/manifest";

export const Route = createFileRoute("/_shell/identity")({
  component: () => <PlannedPage module={identityModule} notice={<FactoryNotice placement="roles" />} />,
});
