import { DropdownMenu } from "radix-ui";
import { LogOut } from "lucide-react";
import { useState } from "react";
import { useAccessState } from "../access";
import { useI18n } from "../i18n/i18n-context";
import { hardNavigate, useNavigation } from "../routing";
import { useSession } from "./session-context";
import { useClearSessionScopedState } from "./session-scope";

/** 顶栏右端的账号头像：显示当前账号与角色，提供退出登录。 */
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
    // 整页重载清不掉 sessionStorage 里的节点作用域，所以这里统一清掉按账号隔离的状态
    // （节点作用域、查询缓存、遥测快照、权限快照）。
    void session.logout().finally(async () => {
      // 先软跳转到登录页让已登录壳层（及其查询观察者）卸载，再清空按账号隔离的状态，
      // 否则仍挂载的观察者会立刻把查询缓存重新填满；最后整页跳转重建其余内存状态。
      await navigate({ to: "/login", replace: true }).catch(() => undefined);
      clearScoped();
      hardNavigate("/login");
    });
  };
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger aria-label={t("shell.account")} className="ml-1 inline-flex size-7 items-center justify-center rounded-full bg-[conic-gradient(from_200deg,var(--brand-ribbon-start),var(--brand-ribbon-mid),var(--brand-highlight),var(--brand-ribbon-start))] p-px focus-visible:outline-2 focus-visible:outline-focus">
        <span className="flex size-full items-center justify-center rounded-full bg-raised font-display text-2xs font-semibold text-fg">{(account[0] ?? "·").toUpperCase()}</span>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="z-(--z-popover) min-w-52 rounded-md border border-line bg-overlay p-1 shadow-overlay animate-pop-in">
          <div className="px-2 py-1.5">
            <div className="text-sm font-medium text-fg">{account || t("session.unknownAccount")}</div>
            {snapshot?.roles.length ? <div className="mt-0.5 font-mono text-xs text-fg-tertiary">{snapshot.roles.join(" · ")}</div> : null}
          </div>
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Item disabled={busy} onSelect={signOut} className="flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm text-fg-secondary outline-none data-highlighted:bg-hover data-highlighted:text-fg data-disabled:opacity-50">
            <LogOut aria-hidden className="size-4" />
            {t("session.signOut")}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
