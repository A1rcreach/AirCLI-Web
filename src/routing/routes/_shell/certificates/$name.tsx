import { createFileRoute } from "@tanstack/react-router";
import { CertificateDetail } from "../../../../modules/certificates/CertificateDetail";

export const Route = createFileRoute("/_shell/certificates/$name")({
  component: function CertificateRoute() {
    return <CertificateDetail name={Route.useParams().name} search={Route.useSearch()} />;
  },
});
