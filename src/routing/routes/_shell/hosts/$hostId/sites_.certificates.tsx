import { createFileRoute, Outlet } from "@tanstack/react-router";
import { CertificatesPage } from "../../../../../modules/certificates/CertificatesPage";
import { parseCertSearch } from "../../../../../modules/certificates/search";

export const Route = createFileRoute("/_shell/hosts/$hostId/sites_/certificates")({
  validateSearch: parseCertSearch,
  component: function HostCertificatesRoute() {
    return <CertificatesPage search={Route.useSearch()} detail={<Outlet />} />;
  },
});
