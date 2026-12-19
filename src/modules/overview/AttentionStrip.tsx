import { useState } from "react";
import { AlertTriangle, ArrowUpRight, ChevronDown, ShieldAlert, ServerOff, Boxes } from "lucide-react";
import { clsx } from "clsx";
import { useI18n } from "../../i18n/i18n-context";
import { AppLink, type RouteParams, type RoutePath, type RouteSearch } from "../../routing";

export interface AttentionAction {
  readonly id: string;
  readonly kind: "host" | "service" | "cert" | "alert";
  readonly severity: "danger" | "warning";
  readonly title: string;
  readonly detail: string;
  readonly to: RoutePath;
  readonly params?: RouteParams;
  readonly search?: RouteSearch;
}

/**
 * 底部按需折叠的「待处理事项」带：
 * 仅在存在异常服务、临期/过期证书、未处理告警或离线主机时出现；
 * 一切正常时返回 null，不画任何空占位大卡，保持全局舞台极度清爽。
 */
export function AttentionStrip({ items }: { items: readonly AttentionAction[] }) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(true);

  if (items.length === 0) return null;

  const dangerCount = items.filter((i) => i.severity === "danger").length;

  return (
    <section
      aria-label={t("overview.attention.title")}
      data-overview-attention=""
      className={clsx(
        "overflow-hidden rounded-(--card-radius) border bg-(--card-bg) bg-(image:--card-sheen) shadow-(--card-shadow) backdrop-blur-(--surface-blur)",
        dangerCount > 0 ? "border-state-danger/35" : "border-state-warning/40",
      )}
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors duration-fast hover:bg-hover/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <AlertTriangle
            aria-hidden
            className={clsx("size-4 shrink-0", dangerCount > 0 ? "text-state-danger" : "text-state-warning")}
          />
          <span className="text-sm font-medium text-fg">{t("overview.attention.title")}</span>
          <span
            className={clsx(
              "rounded-full px-2 py-0.5 font-mono text-2xs font-semibold tabular-nums",
              dangerCount > 0
                ? "bg-state-danger/12 text-state-danger"
                : "bg-state-warning/12 text-state-warning",
            )}
          >
            {items.length}
          </span>
        </div>
        <ChevronDown
          aria-hidden
          className={clsx(
            "size-4 shrink-0 text-fg-tertiary transition-transform duration-fast",
            expanded && "rotate-180",
          )}
        />
      </button>

      {expanded ? (
        <ul className="divide-y divide-line-subtle/80 border-t border-line-subtle">
          {items.slice(0, 8).map((item) => (
            <li key={item.id}>
              <AppLink
                to={item.to}
                params={item.params}
                search={item.search}
                className="group flex items-center gap-3 px-4 py-2.5 text-xs transition-colors duration-fast hover:bg-hover/65"
              >
                <span
                  aria-hidden
                  className={clsx(
                    "inline-flex size-6 shrink-0 items-center justify-center rounded-md",
                    item.severity === "danger"
                      ? "bg-state-danger/12 text-state-danger"
                      : "bg-state-warning/12 text-state-warning",
                  )}
                >
                  {item.kind === "host" ? (
                    <ServerOff className="size-3.5" />
                  ) : item.kind === "service" ? (
                    <Boxes className="size-3.5" />
                  ) : item.kind === "cert" ? (
                    <ShieldAlert className="size-3.5" />
                  ) : (
                    <AlertTriangle className="size-3.5" />
                  )}
                </span>
                <span className="min-w-0 flex-1 truncate font-medium text-fg group-hover:text-accent-fg">
                  {item.title}
                </span>
                <span className="hidden max-w-md truncate text-fg-tertiary narrow:inline">
                  {item.detail}
                </span>
                <ArrowUpRight
                  aria-hidden
                  className="size-3.5 shrink-0 text-fg-tertiary transition-transform duration-fast group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent-fg"
                />
              </AppLink>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
