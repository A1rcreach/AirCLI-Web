import { useMemo } from "react";
import { ShieldCheck } from "lucide-react";
import { useI18n } from "../../../i18n/i18n-context";
import { AppLink } from "../../../navigation";
import { LOCAL_HOST_ID } from "../../../primitive/local-host";
import { Badge } from "../../../components/base/Badge";
import { Skeleton } from "../../../components/base/Skeleton";
import { expiryTier, type ExpiryTier } from "../../certificates/public";
import { CertExpiryTimelineChart, type CertExpiryItem } from "../charts";


import { PanelFrame, PermissionNotice } from "./panel-frame";
import { unixSeconds } from "../../../primitive/time";

export function CertsPanel({
  className,
  certs,
  loading,
  error,
  allowed,
  nowSec,
}: {
  className?: string;
  certs: readonly { name: string; notAfter: number; domains: readonly string[] }[] | undefined;
  loading: boolean;
  error: boolean;
  allowed: boolean;
  nowSec: number;
}) {
  const { t, format } = useI18n();

  const items = useMemo<readonly (CertExpiryItem & { notAfter: number })[]>(() => {
    return (certs ?? []).map((c) => {
      const daysLeft = Math.floor((c.notAfter - nowSec) / 86400);
      const tier: ExpiryTier = expiryTier(c.notAfter, nowSec);
      return { name: c.name, daysLeft, tier, notAfter: c.notAfter };
    });
  }, [certs, nowSec]);

  const urgent = useMemo(
    () => items.filter((i) => i.tier === "expired" || i.tier === "d7" || i.tier === "d14" || i.tier === "d30").sort((a, b) => a.daysLeft - b.daysLeft),
    [items],
  );

  return (
    <PanelFrame
      id="certs"
      title={t("dashboard.panel.certs")}
      icon={<ShieldCheck aria-hidden className="size-4" />}
      link={{ to: "/hosts/$hostId/certificates", params: { hostId: LOCAL_HOST_ID }, search: { expiring: 30 } }}
      className={className}
    >
      {!allowed ? (
        <PermissionNotice op="cert.list" />
      ) : loading ? (
        <Skeleton className="h-40 w-full rounded-md" />
      ) : error ? (
        <p className="text-xs text-state-danger">{t("overview.loadFailed")}</p>
      ) : items.length === 0 ? (
        <p className="py-6 text-center text-xs text-fg-tertiary">{t("dashboard.certs.empty")}</p>
      ) : (
        <div className="flex flex-1 flex-col gap-3">
          <CertExpiryTimelineChart
            items={items}
            daysUnit={t("dashboard.certs.daysUnit")}
            label={t("dashboard.panel.certs")}
          />
          {urgent.length > 0 ? (
            <ul className="-mx-1.5 flex flex-col divide-y divide-line-subtle border-t border-line-subtle pt-1">
              {urgent.slice(0, 4).map((c) => (
                <li key={c.name}>
                  <AppLink
                    to="/hosts/$hostId/certificates/$name"
                    params={{ hostId: LOCAL_HOST_ID, name: c.name }}
                    className="flex items-center justify-between gap-2 rounded px-1.5 py-1.5 text-xs transition-colors hover:bg-hover"
                  >
                    <span className="truncate font-mono text-fg">{c.name}</span>
                    <Badge tone={c.tier === "expired" || c.tier === "d7" ? "danger" : "warning"}>
                      {format.relative(unixSeconds(c.notAfter), unixSeconds(nowSec))}
                    </Badge>
                  </AppLink>
                </li>
              ))}
            </ul>
          ) : (
            <p className="border-t border-line-subtle pt-2 text-xs text-fg-tertiary">
              {t("overview.cert.allGood", { n: items.length })}
            </p>
          )}
        </div>
      )}
    </PanelFrame>
  );
}
