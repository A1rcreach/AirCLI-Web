import { createFileRoute, Outlet } from "@tanstack/react-router";
import { CertificatesPage } from "../../../modules/certificates/CertificatesPage";
import { parseCertSearch } from "../../../modules/certificates/model";

export const Route = createFileRoute("/_shell/certificates")({
  validateSearch: parseCertSearch,
  component: function CertificatesRoute() {
    return <CertificatesPage search={Route.useSearch()} detail={<Outlet />} />;
  },
});
