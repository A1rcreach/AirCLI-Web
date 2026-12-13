import { createFileRoute } from "@tanstack/react-router";
import { PlannedPage } from "../../../modules/PlannedPage";
import { certificatesModule } from "../../../modules/certificates/manifest";

export const Route = createFileRoute("/_shell/certificates")({
  component: () => <PlannedPage module={certificatesModule} />,
});
