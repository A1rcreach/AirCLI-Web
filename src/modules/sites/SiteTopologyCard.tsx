import { Globe, Layers, ShieldAlert, ShieldCheck } from "lucide-react";
import { clsx } from "clsx";
import { SpotlightCard } from "../../motion";
import { MetricIcon } from "../../components/visual";
import { useI18n } from "../../i18n/i18n-context";
import type { GatewaySite, PlacedCert } from "./source";

export interface SiteTopologyCardProps {
  site: GatewaySite;
  placedCert?: PlacedCert;
  selected?: boolean;
  onSelect?: () => void;
  /** 详情面板内使用的紧凑拓扑模式 */
  compact?: boolean;
}

/**
 * 边缘网关可视化链路卡：
 * 将站点关系直观呈现为「域名入口 → TLS 证书状态 → 边缘路由与上游服务」三段式光学拓扑，
 * 节点间以 1px 发光发丝线连接，证书缺失或未落位时自动切告警琥珀色。
 */
export function SiteTopologyCard({ site, placedCert, selected = false, onSelect, compact = false }: SiteTopologyCardProps) {
  const { t } = useI18n();
  const hasCert = Boolean(site.cert);
  const certReady = hasCert && Boolean(placedCert);
  const certTone: "success" | "warning" = certReady ? "success" : "warning";

  const content = (
    <div className={clsx("flex flex-col gap-3.5", compact ? "p-3.5" : "p-4 narrow:p-5")}>
      {/* 顶部：站点标识与状态 */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden
            className="surface-chamfer-sm grid size-7 shrink-0 place-items-center border border-line bg-inset text-accent-fg"
          >
            <Globe className="size-3.5" />
          </span>
          <span className="truncate font-mono text-sm font-semibold text-fg">{site.name}</span>
        </div>
        <span
          data-tone={certTone}
          className={clsx(
            "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 font-mono text-2xs font-medium",
            certReady
              ? "bg-state-success-soft text-state-success"
              : "bg-state-warning-soft text-state-warning",
          )}
        >
          {certReady ? <ShieldCheck aria-hidden className="size-3" /> : <ShieldAlert aria-hidden className="size-3" />}
          {site.cert ? (placedCert ? site.cert : t("sites.notPlaced")) : t("sites.noCert")}
        </span>
      </div>

      {/* 三段式拓扑链路：域名入口 → TLS 证书 → 路由上游（轻微错落景深） */}
      <div className={clsx("grid items-center gap-2", compact ? "grid-cols-1" : "grid-cols-1 compact:grid-cols-[minmax(0,1fr)_28px_minmax(0,0.85fr)_28px_minmax(0,1.2fr)]")}>
        {/* Stage 1: 域名入口 */}
        <div className="rounded-md border border-line-subtle bg-inset/75 px-3 py-2">
          <p className="flex items-center gap-1.5 type-overline text-fg-tertiary"><MetricIcon kind="sites" size="xs" />{t("sites.col.hosts")}</p>
          <p className="mt-1 truncate font-mono text-xs text-fg">
            {site.hosts[0] ?? "—"}
            {site.hosts.length > 1 ? <span className="ml-1.5 text-fg-tertiary">+{site.hosts.length - 1}</span> : null}
          </p>
        </div>

        {/* 连线 1 */}
        {compact ? null : (
          <div aria-hidden className="hidden items-center justify-center compact:flex">
            <svg width="28" height="14" viewBox="0 0 28 14" fill="none">
              <line x1="0" y1="7" x2="22" y2="7" className="ac-topology-link" data-tone={certTone} strokeWidth="1.25" strokeDasharray="3 2" />
              <circle cx="24" cy="7" r="2.2" fill={certReady ? "var(--color-success)" : "var(--color-warning)"} />
            </svg>
          </div>
        )}

        {/* Stage 2: TLS 证书 */}
        <div className={clsx("rounded-md border px-3 py-2", certReady ? "border-line-subtle bg-surface/90 compact:-translate-y-0.5" : "border-state-warning/35 bg-state-warning-soft/40")}>
          <p className="flex items-center gap-1.5 type-overline text-fg-tertiary"><MetricIcon kind="certificates" size="xs" />{t("sites.col.cert")}</p>
          <p className={clsx("mt-1 truncate font-mono text-xs", certReady ? "text-accent-fg" : "text-state-warning")}>
            {site.cert || t("sites.noCert")}
          </p>
        </div>

        {/* 连线 2 */}
        {compact ? null : (
          <div aria-hidden className="hidden items-center justify-center compact:flex">
            <svg width="28" height="14" viewBox="0 0 28 14" fill="none">
              <line x1="0" y1="7" x2="22" y2="7" className="ac-topology-link" strokeWidth="1.25" />
              <path d="M20 4 L25 7 L20 10" stroke="var(--brand-highlight)" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        )}

        {/* Stage 3: 边缘路由 → 上游服务 */}
        <div className="rounded-md border border-line-subtle bg-inset/75 px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <p className="type-overline text-fg-tertiary">{t("sites.col.upstream")}</p>
            <Layers aria-hidden className="size-3 text-fg-disabled" />
          </div>
          <div className="mt-1 flex flex-col gap-0.5">
            {compact ? (
              <p className="font-mono text-xs text-fg-secondary">
                {site.routes.length} {t("sites.col.routes")}
              </p>
            ) : (
              <>
                {site.routes.slice(0, 2).map((r) => (
                  <p key={r.path} className="truncate font-mono text-xs text-fg-secondary">
                    <span className="text-accent-fg">{r.path}</span>
                    <span className="mx-1 text-fg-disabled">→</span>
                    <span>{r.upstream === "console" ? t("sites.upstream.console") : r.upstream}</span>
                  </p>
                ))}
                {site.routes.length > 2 ? <p className="font-mono text-2xs text-fg-tertiary">+{site.routes.length - 2}</p> : null}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  if (compact) {
    return (
      <div data-surface="topology" className="surface-hero hairline-top overflow-hidden rounded-lg">
        {content}
      </div>
    );
  }

  return (
    <SpotlightCard
      glow={selected ? "accent" : "subtle"}
      data-state={selected ? "selected" : "idle"}
      className={clsx(
        "cursor-pointer transition-transform duration-fast hover:-translate-y-0.5",
        selected && "border-accent-fg/50 ring-1 ring-accent-fg/30",
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        className="block w-full text-left focus-visible:outline-none"
      >
        {content}
      </button>
    </SpotlightCard>
  );
}
