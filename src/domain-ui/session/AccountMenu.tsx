import { LogOut, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { useAccessState } from "../../access";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../components/base/DropdownMenu";
import { useI18n } from "../../i18n/i18n-context";
import { hardNavigate, useNavigation, type RoutePath } from "../../navigation";
import { useSession } from "../../session/session-context";
import { useClearSessionScopedState } from "../../session/session-scope";

export interface AccountMenuNavItem {
  readonly id: string;
  readonly to: RoutePath;
  readonly label: string;
  readonly icon: LucideIcon;
}

export interface AccountMenuProps {
  /** 由统一声明式导航树投影注入的个人域快捷入口，不在 session 层硬编码 */
  readonly items?: readonly AccountMenuNavItem[];
}

/** 顶栏右端的账号头像菜单：展示当前账号与角色，聚合个人设置、登录会话、性能诊断与退出登录。 */
export function AccountMenu({ items = [] }: AccountMenuProps) {
  const { t } = useI18n();
  const session = useSession();
  const { snapshot } = useAccessState();
  const clearScoped = useClearSessionScopedState();
  const { navigate } = useNavigation();
  const [busy, setBusy] = useState(false);
  const account = snapshot?.account ?? "";

  const signOut = () => {
    setBusy(true);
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
        {items.length > 0 ? <DropdownMenuSeparator /> : null}
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <DropdownMenuItem
              key={item.id}
              icon={<Icon className="size-4" />}
              onSelect={() => void navigate({ to: item.to })}
            >
              {item.label}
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
