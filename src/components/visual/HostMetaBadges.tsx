import { clsx } from "clsx";
import {
  Activity,
  Container,
  Crown,
  Globe,
  Layers,
  MapPin,
  Network,
  Radio,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import type {
  CapabilityKind,
  CapabilityMeta,
  OsDistro,
  OsMeta,
  RegionMeta,
} from "../../node-scope/host-meta";

/**
 * 统一线性 OS 发行版微图标：
 * - 严格 16×16 视窗、1.5 线宽、单色 currentColor（与 lucide-react 1.75 线宽视觉融合，零彩色割裂）。
 */
function OsDistroGlyph({ distro, className }: { readonly distro: OsDistro; readonly className?: string }) {
  const base = clsx("size-3 shrink-0 text-fg-tertiary", className);
  switch (distro) {
    case "ubuntu":
      return (
        <svg viewBox="0 0 16 16" fill="none" aria-hidden className={base}>
          <circle cx="8" cy="8" r="4.8" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="8" cy="2.6" r="1.15" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="3.4" cy="10.7" r="1.15" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="12.6" cy="10.7" r="1.15" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
    case "debian":
      return (
        <svg viewBox="0 0 16 16" fill="none" aria-hidden className={base}>
          <path
            d="M9.6 13.3C6.2 13.7 3.3 11.4 3.1 8.1 2.9 4.9 5.4 2.6 8.4 2.7c2.6.1 4.5 2 4.4 4.4-.1 2.1-1.7 3.5-3.6 3.4-1.5-.1-2.6-1.2-2.4-2.7.1-1.1 1-1.7 2-1.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      );
    case "alpine":
      return (
        <svg viewBox="0 0 16 16" fill="none" aria-hidden className={base}>
          <path d="M2.2 12L6.4 5.2L9.6 9.8L11.2 7.5L13.8 12H2.2Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "arch":
      return (
        <svg viewBox="0 0 16 16" fill="none" aria-hidden className={base}>
          <path d="M8 2.4L13 13.2L9.9 11.7L8 12.5L6.1 11.7L3 13.2L8 2.4Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "centos":
    case "rhel":
    case "fedora":
    case "rocky":
    case "alma":
      return (
        <svg viewBox="0 0 16 16" fill="none" aria-hidden className={base}>
          <rect x="3" y="3" width="10" height="10" rx="2.4" stroke="currentColor" strokeWidth="1.5" />
          <path d="M8 3.5V12.5M3.5 8H12.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case "macos":
      return (
        <svg viewBox="0 0 16 16" fill="none" aria-hidden className={base}>
          <path
            d="M11.6 8.3c0-1.4 1.1-2.1 1.2-2.2-.7-1-1.7-1.1-2.1-1.1-.9-.1-1.7.5-2.2.5-.4 0-1.1-.5-1.9-.5-1 0-1.9.6-2.4 1.5-1 1.8-.3 4.4.7 5.8.5.7 1.1 1.5 1.9 1.4.7 0 1-.5 1.9-.5s1.1.5 1.9.5c.8 0 1.3-.7 1.8-1.4.6-.8.8-1.6.8-1.7-.1 0-1.6-.6-1.6-2.3Z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M9.6 3.5c.4-.5.6-1 .6-1.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case "windows":
      return (
        <svg viewBox="0 0 16 16" fill="none" aria-hidden className={base}>
          <rect x="2.8" y="2.8" width="4.4" height="4.4" rx="0.8" stroke="currentColor" strokeWidth="1.5" />
          <rect x="8.8" y="2.8" width="4.4" height="4.4" rx="0.8" stroke="currentColor" strokeWidth="1.5" />
          <rect x="2.8" y="8.8" width="4.4" height="4.4" rx="0.8" stroke="currentColor" strokeWidth="1.5" />
          <rect x="8.8" y="8.8" width="4.4" height="4.4" rx="0.8" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
    default:
      return <Terminal aria-hidden strokeWidth={1.75} className={base} />;
  }
}

export interface OsBadgeProps {
  readonly os: OsMeta;
  /** 是否附带架构标签（如 arm64 / amd64） */
  readonly showArch?: boolean;
  readonly className?: string;
}

/** 操作系统发行版微徽章：无真实 OS 且无架构时不渲染占位，绝不臆造 Linux */
export function OsBadge({ os, showArch = false, className }: OsBadgeProps) {
  const hasLabel = Boolean(os.label);
  const hasArch = Boolean(showArch && os.arch);
  if (!hasLabel && !hasArch) return null;

  return (
    <span
      className={clsx(
        "inline-flex max-w-full items-center gap-1 rounded-full border border-line-subtle bg-inset/65 px-2 py-0.5 text-2xs font-medium text-fg-secondary",
        className,
      )}
    >
      <OsDistroGlyph distro={os.distro} />
      {hasLabel ? <span className="truncate">{os.label}</span> : null}
      {hasLabel && hasArch ? (
        <span aria-hidden className="text-fg-disabled">·</span>
      ) : null}
      {hasArch ? (
        <span className="shrink-0 font-mono text-fg-tertiary">{os.arch}</span>
      ) : null}
    </span>
  );
}

export interface RegionBadgeProps {
  readonly region: RegionMeta | null;
  readonly locale?: "zh" | "en";
  readonly fallback?: string;
  readonly className?: string;
}

/** 地区微徽章（国旗或统一 MapPin 微图标） */
export function RegionBadge({
  region,
  locale = "zh",
  fallback = "—",
  className,
}: RegionBadgeProps) {
  if (!region) {
    return (
      <span
        className={clsx(
          "inline-flex items-center gap-1 rounded-full border border-line-subtle bg-inset/55 px-2 py-0.5 text-2xs font-medium text-fg-tertiary",
          className,
        )}
      >
        <Globe aria-hidden strokeWidth={1.75} className="size-3 shrink-0" />
        <span>{fallback}</span>
      </span>
    );
  }

  const label = locale === "en" ? region.nameEn : region.nameZh;

  return (
    <span
      title={`${region.code} · ${label}`}
      className={clsx(
        "inline-flex items-center gap-1 rounded-full border border-line-subtle bg-inset/65 px-2 py-0.5 text-2xs font-medium text-fg-secondary",
        className,
      )}
    >
      {region.flag ? (
        <span aria-hidden className="text-xs leading-none">
          {region.flag}
        </span>
      ) : (
        <MapPin aria-hidden strokeWidth={1.75} className="size-3 shrink-0 text-fg-tertiary" />
      )}
      <span className="truncate">{label}</span>
    </span>
  );
}

function CapabilityIcon({ kind }: { readonly kind: CapabilityKind }) {
  const cls = "size-3 shrink-0 text-fg-tertiary";
  switch (kind) {
    case "hub":
      return <Crown aria-hidden strokeWidth={1.75} className="size-3 shrink-0 text-accent-fg" />;
    case "edge":
      return <Radio aria-hidden strokeWidth={1.75} className={cls} />;
    case "docker":
      return <Container aria-hidden strokeWidth={1.75} className={cls} />;
    case "restore":
      return <RotateCcw aria-hidden strokeWidth={1.75} className={cls} />;
    case "gateway":
      return <Network aria-hidden strokeWidth={1.75} className={cls} />;
    case "tls":
      return <ShieldCheck aria-hidden strokeWidth={1.75} className={cls} />;
    case "systemd":
      return <Layers aria-hidden strokeWidth={1.75} className={cls} />;
    case "monitor":
      return <Activity aria-hidden strokeWidth={1.75} className={cls} />;
    case "sync":
      return <RefreshCw aria-hidden strokeWidth={1.75} className={cls} />;
    default:
      return <Terminal aria-hidden strokeWidth={1.75} className={cls} />;
  }
}

export interface CapabilityBadgeProps {
  readonly capability: CapabilityMeta;
  readonly className?: string;
}

/** 单个主机能力微胶囊 */
export function CapabilityBadge({ capability, className }: CapabilityBadgeProps) {
  const highlight = capability.kind === "hub";
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-2xs font-medium",
        highlight
          ? "border-accent/35 bg-accent-soft text-accent-fg"
          : "border-line-subtle bg-inset/60 text-fg-secondary",
        className,
      )}
    >
      <CapabilityIcon kind={capability.kind} />
      <span>{capability.label}</span>
    </span>
  );
}

export interface CapabilityBadgesProps {
  readonly capabilities: readonly CapabilityMeta[];
  /** 最多展示几枚，超出时折叠为 +N */
  readonly max?: number;
  readonly className?: string;
}

/** 一组主机能力微胶囊 */
export function CapabilityBadges({ capabilities, max = 4, className }: CapabilityBadgesProps) {
  if (capabilities.length === 0) return null;
  const visible = capabilities.slice(0, max);
  const rest = capabilities.length - visible.length;

  return (
    <div className={clsx("flex flex-wrap items-center gap-1.5", className)}>
      {visible.map((cap) => (
        <CapabilityBadge key={cap.key} capability={cap} />
      ))}
      {rest > 0 ? (
        <span className="inline-flex items-center rounded-full border border-line-subtle bg-inset/50 px-1.5 py-0.5 font-mono text-2xs text-fg-tertiary">
          +{rest}
        </span>
      ) : null}
    </div>
  );
}
