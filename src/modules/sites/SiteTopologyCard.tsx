import { useId } from "react";
import { Globe, Layers, ShieldAlert, ShieldCheck } from "lucide-react";
import { clsx } from "clsx";
import { SpotlightCard } from "../../runtime/motion";
import { MetricIcon } from "../../components/visual";
import { useI18n } from "../../i18n/i18n-context";
import { StatusIndicator } from "../../components/base/StatusIndicator";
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
 * 纯 SVG 网关光学流线连接器：
 * 底层静态发丝轨（.ac-topology-track）+ 方向流动光束（.ac-topology-flow），
 * 全部走语义主题令牌，减弱动效或降档时自动退化为静止光学连线。
 */
function TopologyFlowLink({ tone }: { tone: "accent" | "success" | "warning" }) {
  const uid = "tf" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const gradEnd =
    tone === "success"
      ? "var(--color-success)"
      : tone === "warning"
        ? "var(--color-warning)"
        : "var(--brand-highlight)";
  return (
    <div aria-hidden data-topology-flow={tone} className="hidden items-center justify-center compact:flex">
      <svg width="36" height="18" viewBox="0 0 36 18" fill="none" className="overflow-visible">
        <defs>
          <linearGradient id={uid} x1="0" y1="9" x2="34" y2="9" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={gradEnd} stopOpacity="0.22" />
            <stop offset="65%" stopColor={gradEnd} stopOpacity="0.92" />
            <stop offset="100%" stopColor={gradEnd} stopOpacity="1" />
          </linearGradient>
        </defs>
        <line x1="0" y1="9" x2="30" y2="9" className="ac-topology-track" strokeWidth="1" />
        <line
          x1="0"
          y1="9"
          x2="30"
          y2="9"
          className="ac-topology-flow"
          data-tone={tone === "accent" ? undefined : tone}
          stroke={"url(#" + uid + ")"}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M27 5.5 L32 9 L27 12.5"
          stroke={gradEnd}
          strokeWidth="1.25"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.88"
        />
      </svg>
    </div>
  );
}

/**
 * 边缘网关可视化链路卡：
 * 将真实站点配置呈现为「域名入口 → TLS 证书状态 → 边缘路由与上游服务」三段式电影感光学拓扑，
 * 外框采用 mask-composite 1px 方向性渐变描边，节点间以纯 SVG 流动光束连接。
 */
export function SiteTopologyCard({ site, placedCert, selected = false, onSelect, compact = false }: SiteTopologyCardProps) {
  const { t } = useI18n();
  const hasCert = Boolean(site.cert);
  const certReady = hasCert && Boolean(placedCert);
  const certTone: "success" | "warning" = certReady ? "success" : "warning";

  const content = (
    <div className={clsx("relative flex flex-col gap-3.5", compact ? "p-3.5" : "p-4 narrow:p-5")}>
      {/* 顶部：站点标识、状态心跳与证书徽标 */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden
            className="material-rim-subtle grid size-7 shrink-0 place-items-center rounded-md bg-inset/80 text-accent-fg"
          >
            <Globe className="size-3.5" />
          </span>
          <StatusIndicator state={certReady ? "online" : "warning"} size="card" />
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

      {/* 三段式光学拓扑链路：域名入口 → TLS 证书 → 边缘路由上游 */}
      <div
        className={clsx(
          "grid items-center gap-2",
          compact ? "grid-cols-1" : "grid-cols-1 compact:grid-cols-[minmax(0,1fr)_36px_minmax(0,0.86fr)_36px_minmax(0,1.2fr)]",
        )}
      >
        {/* Stage 1: 域名入口 */}
        <div className="material-rim-subtle rounded-md bg-inset/55 px-3 py-2">
          <p className="flex items-center gap-1.5 type-overline text-fg-tertiary">
            <MetricIcon kind="sites" size="xs" />
            {t("sites.col.hosts")}
          </p>
          <p className="mt-1 truncate font-mono text-xs text-fg">
            {site.hosts[0] ?? "—"}
            {site.hosts.length > 1 ? <span className="ml-1.5 text-fg-tertiary">+{site.hosts.length - 1}</span> : null}
          </p>
        </div>

        {/* 光学流线 1：域名 → TLS */}
        {compact ? null : <TopologyFlowLink tone={certTone} />}

        {/* Stage 2: TLS 证书（焦点微抬层） */}
        <div
          className={clsx(
            "rounded-md px-3 py-2",
            certReady
              ? "material-rim bg-surface/85 compact:-translate-y-0.5"
              : "border border-state-warning/35 bg-state-warning-soft/40",
          )}
        >
          <p className="flex items-center gap-1.5 type-overline text-fg-tertiary">
            <MetricIcon kind="certificates" size="xs" />
            {t("sites.col.cert")}
          </p>
          <p className={clsx("mt-1 truncate font-mono text-xs", certReady ? "text-accent-fg" : "text-state-warning")}>
            {site.cert || t("sites.noCert")}
          </p>
        </div>

        {/* 光学流线 2：TLS → 上游路由 */}
        {compact ? null : <TopologyFlowLink tone="accent" />}

        {/* Stage 3: 边缘路由 → 上游服务 */}
        <div className="material-rim-subtle rounded-md bg-inset/55 px-3 py-2">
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
      <div data-surface="topology" className="surface-hero material-rim relative overflow-hidden rounded-lg border-transparent">
        <div aria-hidden className="horizon-glow" />
        {content}
      </div>
    );
  }

  return (
    <SpotlightCard
      glow={selected ? "accent" : "subtle"}
      data-surface="topology"
      data-state={selected ? "selected" : "idle"}
      className={clsx(
        "material-rim cursor-pointer border-transparent transition-transform duration-fast hover:-translate-y-0.5",
        selected && "ring-1 ring-accent-fg/35",
      )}
    >
      {selected ? <div aria-hidden className="horizon-glow" /> : null}
      <button
        type="button"
        onClick={onSelect}
        className="relative z-1 block w-full text-left focus-visible:outline-none"
      >
        {content}
      </button>
    </SpotlightCard>
  );
}
