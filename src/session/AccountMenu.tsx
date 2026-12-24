import { Gauge, LogOut, MonitorSmartphone, SlidersHorizontal, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { useAccessState } from "../access";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../components/base/DropdownMenu";
import { useI18n } from "../i18n/i18n-context";
import type { MessageKey } from "../i18n/locale";
import { hardNavigate, useNavigation, type RoutePath } from "../routing";
import { useSession } from "./session-context";
import { useClearSessionScopedState } from "./session-scope";

interface AccountNavMenuItem {
  readonly id: string;
  readonly to: RoutePath;
  readonly labelKey: MessageKey;
  readonly icon: LucideIcon;
}

const ACCOUNT_NAV_MENU_ITEMS: readonly AccountNavMenuItem[] = [
  { id: "settings", to: "/account/settings", labelKey: "nav.account.settings", icon: SlidersHorizontal },
  { id: "sessions", to: "/account/sessions", labelKey: "nav.account.sessions", icon: MonitorSmartphone },
  { id: "performance", to: "/account/performance", labelKey: "nav.account.performance", icon: Gauge },
];

/** 顶栏右端的账号头像菜单：展示当前账号与角色，聚合个人设置、登录会话、性能诊断与退出登录。 */
export function AccountMenu() {
  const { t } = useI18n();
  const session = useSession();
  const { snapshot } = useAccessState();
  const clearScoped = useClearSessionScopedState();
  const { navigate } = useNavigation();
  const [busy, setBusy] = useState(false);
  const account = snapshot?.account ?? "";

  const signOut = () => {
    setBusy(true);
    // 会话已失效时登出也会失败；两种情况都整页回登录页（整页重载重建内存状态）。
    // 整页重载清不掉 sessionStorage 里的节点作用域，所以这里统一清掉按账号隔离的状态。
    void session.logout().finally(async () => {
      await navigate({ to: "/login", replace: true }).catch(() => undefined);
      clearScoped();
      hardNavigate("/login");
    });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("shell.account")}
        className="ml-1 inline-flex size-7 items-center justify-center rounded-full bg-[conic-gradient(from_200deg,var(--brand-ribbon-start),var(--brand-ribbon-mid),var(--brand-highlight),var(--brand-ribbon-start))] p-px focus-visible:outline-2 focus-visible:outline-focus"
      >
        <span className="flex size-full items-center justify-center rounded-full bg-raised font-display text-2xs font-semibold text-fg">
          {(account[0] ?? "·").toUpperCase()}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={6} className="min-w-56">
        <div className="px-2.5 py-2">
          <div className="truncate text-sm font-medium text-fg">{account || t("session.unknownAccount")}</div>
          {snapshot?.roles.length ? (
            <div className="mt-0.5 truncate font-mono text-2xs text-fg-tertiary">{snapshot.roles.join(" · ")}</div>
          ) : null}
        </div>
        <DropdownMenuSeparator />
        {ACCOUNT_NAV_MENU_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <DropdownMenuItem
              key={item.id}
              icon={<Icon className="size-4" />}
              onSelect={() => void navigate({ to: item.to })}
            >
              {t(item.labelKey)}
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          tone="danger"
          icon={<LogOut className="size-4" />}
          unavailableReason={busy ? t("common.loading") : undefined}
          onSelect={signOut}
        >
          {t("session.signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
