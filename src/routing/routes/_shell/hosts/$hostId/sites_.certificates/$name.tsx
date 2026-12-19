import { createFileRoute } from "@tanstack/react-router";
import { CertificateDetail } from "../../../../../../modules/certificates/CertificateDetail";

export const Route = createFileRoute("/_shell/hosts/$hostId/sites_/certificates/$name")({
  component: function HostCertificateDetailRoute() {
    return <CertificateDetail name={Route.useParams().name} search={Route.useSearch()} />;
  },
});
