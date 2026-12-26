import { type ReactNode } from "react";
import { Lock } from "lucide-react";
import { NavigationCue } from "../../../components/base/NavigationCue";
import { clsx } from "clsx";
import { useI18n } from "../../../i18n/i18n-context";
import { useAvailability, describeCause, type OpName } from "../../../access";
import { AppLink, type RouteParams, type RoutePath, type RouteSearch } from "../../../navigation";
import { Card } from "../../../components/base/Card";
import { type DashboardPanelId } from "../layout-prefs";


export function PanelFrame({
  id,
  title,
  icon,
  subtitle,
  link,
  aside,
  className,
  children,
}: {
  id: DashboardPanelId;
  title: string;
  icon: ReactNode;
  subtitle?: ReactNode;
  link?: { to: RoutePath; params?: RouteParams; search?: RouteSearch };
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <Card as="section" aria-label={title} data-dashboard-panel={id} className={clsx("flex min-w-0 flex-col", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle bg-(image:--card-head-bg) px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-fg-secondary">{icon}</span>
          <h2 className="truncate text-sm font-semibold text-fg">{title}</h2>
          {subtitle ? <span className="hidden truncate text-2xs text-fg-tertiary narrow:inline">{subtitle}</span> : null}
        </div>
        <div className="flex items-center gap-2">
          {aside}
          {link ? (
            <AppLink
              to={link.to}
              params={link.params}
              search={link.search}
              aria-label={t("overview.open", { page: title })}
              className="group inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-2xs text-fg-tertiary transition-colors hover:bg-hover hover:text-accent-fg"
            >
              <span>{t("dashboard.panel.detail")}</span>
              <NavigationCue kind="drill" className="size-3" />
            </AppLink>
          ) : null}
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col p-4">{children}</div>
    </Card>
  );
}

export function PermissionNotice({ op, reason }: { op: OpName; reason?: Parameters<typeof describeCause>[0] }) {
  const i18n = useI18n();
  const avail = useAvailability(op);
  const cause = reason ?? (avail.state === "unavailable" ? avail.cause : undefined);
  const text = cause ? describeCause(cause, i18n) : i18n.t("dashboard.permission.denied");
  return (
    <div
      data-permission-notice={op}
      className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-line-subtle bg-inset/50 px-4 py-8 text-center"
    >
      <Lock aria-hidden className="size-5 text-fg-tertiary" />
      <p className="text-sm font-medium text-fg-secondary">{i18n.t("dashboard.permission.title")}</p>
      <p className="max-w-md text-xs text-fg-tertiary">{text}</p>
    </div>
  );
}
