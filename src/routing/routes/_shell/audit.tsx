import { createFileRoute } from "@tanstack/react-router";
import { PlannedPage } from "../../../modules/PlannedPage";
import { auditModule } from "../../../modules/audit/manifest";

export const Route = createFileRoute("/_shell/audit")({
  component: () => <PlannedPage module={auditModule} />,
});
