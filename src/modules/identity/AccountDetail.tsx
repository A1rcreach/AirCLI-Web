import { useCallback, useState } from "react";
import { Trash2, UserCheck, UserX } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";

import { InspectorContent } from "../../layout/InspectorContent";
import { Fields } from "../../components/composite/Fields";
import { ResourceView } from "../../components/composite/ResourceView";
import { ActionButton } from "../../components/composite/ActionButton";
import { useRunAction } from "../../components/composite/run-action";
import { useListDetail } from "../../components/composite/list-detail";
import { Select } from "../../components/base/Select";
import { Badge } from "../../components/base/Badge";
import { useResource } from "../../primitive/async";
import { useNow } from "../../primitive/time";
import { AppLink, useNavigation } from "../../routing";
import { useAccessState } from "../../access";
import { SessionList } from "../../session";
import { useIdentitySource } from "./identity-source-context";
import { AccountStateBadge } from "./labels";
import { accountState, type AccountSearch } from "./model";

/** /identity/accounts/$account：账号详情。改角色、停用、删除都是高危写（确认档由后端给）；密码与 TOTP 只显示状态。 */
export function AccountDetail({ name, search }: { name: string; search: AccountSearch }) {
  const { t, format } = useI18n();
  const source = useIdentitySource();
  const list = useListDetail(name);
  const now = useNow();
  const run = useRunAction();
  const { navigate } = useNavigation();
  // 列表已经有全部字段；详情重读一次全表（没有 show op），写操作后与列表一起刷新
  const accounts = useResource((signal) => source.accounts(signal), [source]);
  const roles = useResource((signal) => source.roles(signal), [source]);
  const [adding, setAdding] = useState("");
  // 自己的会话只在设置页“我的登录会话”里管理，这里只管别人的
  const self = useAccessState().snapshot?.account === name;
  const close = useCallback(() => void navigate({ to: "/identity/accounts", search: { ...search } }), [navigate, search]);
  const act = async (fn: () => Promise<void>, done: string, after?: () => void) => {
    if (await run(fn, done)) {
      list.reload();
      accounts.reload();
      after?.();
    }
  };
  return (
    <InspectorContent title={name} onClose={close}>
      <ResourceView resource={accounts}>
        {(all) => {
          const a = all.find((x) => x.name === name);
          if (!a) return <p className="text-sm text-fg-tertiary">{t("identity.accountGone", { name })}</p>;
          const addable = roles.status === "ready" ? roles.data.map((r) => r.name).filter((r) => !a.roles.includes(r)) : [];
          const pick = addable.includes(adding) ? adding : (addable[0] ?? "");
          return (
            <>
              <header className="flex flex-col gap-2">
                <p className="text-base font-medium text-fg">{a.name}</p>
                <div className="flex flex-wrap gap-2">
                  <AccountStateBadge state={accountState(a, now)} />
                  {a.totp ? <Badge tone="success">{t("identity.totp.on")}</Badge> : null}
                </div>
              </header>
              <Fields
                items={[
                  [t("identity.col.host"), a.host ? a.host + (a.hostUid !== null ? " · uid " + a.hostUid : "") : t("identity.hostNone"), { mono: Boolean(a.host) }],
                  [t("identity.password"), a.password ? t("identity.password.set") : t("identity.password.unset")],
                  [t("identity.col.totp"), a.totp ? t("identity.totp.on") : t("identity.totp.off")],
                  ...(a.lockedUntil > now ? [[t("identity.lockedUntil"), format.dateTime(a.lockedUntil) + " · " + format.relative(a.lockedUntil, now)] as const] : []),
                  [t("identity.col.created"), format.dateTime(a.createdAt), { mono: true }],
                  ...(a.note ? [[t("identity.create.note"), a.note] as const] : []),
                ]}
              />
              <section className="flex flex-col gap-2">
                <p className="type-overline">{t("identity.col.roles")}</p>
                <p className="text-xs text-fg-tertiary">{t("identity.rolesUnion")}</p>
                <ul className="flex flex-col gap-1.5">
                  {a.roles.map((r) => (
                    <li key={r} className="flex items-center justify-between gap-2 rounded-md border border-line-subtle bg-inset px-3 py-1.5">
                      <AppLink to="/identity/roles/$role" params={{ role: r }} className="font-mono text-sm text-fg hover:underline">
                        {r}
                      </AppLink>
                      <ActionButton op="identity.account.role.remove" subject={name} variant="ghost" question={t("identity.role.removeQuestion", { role: r, name })} onRun={() => void act(() => source.removeRole(name, r), t("identity.role.removed", { role: r, name }))}>
                        {t("identity.role.remove")}
                      </ActionButton>
                    </li>
                  ))}
                  {a.roles.length === 0 ? <li className="text-sm text-fg-tertiary">{t("identity.noRoles")}</li> : null}
                </ul>
                {addable.length ? (
                  <div className="flex items-end gap-2">
                    <div className="min-w-0 flex-1">
                      <Select label={t("identity.role.add")} value={pick} onValueChange={setAdding} options={addable.map((r) => ({ value: r, label: r }))} />
                    </div>
                    <ActionButton op="identity.account.role.add" subject={name} question={t("identity.role.addQuestion", { role: pick, name })} onRun={() => void act(() => source.addRole(name, pick), t("identity.role.added", { role: pick, name }), () => setAdding(""))}>
                      {t("identity.role.addButton")}
                    </ActionButton>
                  </div>
                ) : null}
              </section>
              <section className="flex flex-col gap-2">
                <p className="type-overline">{t("identity.session.title")}</p>
                {self ? (
                  <p className="text-sm text-fg-tertiary">
                    {t("identity.session.selfNote")}{" "}
                    <AppLink to="/settings/$category" params={{ category: "sessions" }} className="text-accent-fg hover:underline">
                      {t("identity.session.selfLink")}
                    </AppLink>
                  </p>
                ) : (
                  <SessionList account={name} label={t("identity.session.label", { name })} />
                )}
              </section>
              <AppLink to="/audit" search={{ account: name }} className="text-sm text-accent-fg hover:underline">
                {t("identity.auditLink")}
              </AppLink>
              <div className="flex flex-wrap gap-2 border-t border-line-subtle pt-4">
                {a.disabled ? (
                  <ActionButton op="identity.account.enable" subject={name} icon={<UserCheck aria-hidden className="size-3.5" />} question={t("identity.enableQuestion", { name })} onRun={() => void act(() => source.setDisabled(name, false), t("identity.enabled", { name }))}>
                    {t("identity.enable")}
                  </ActionButton>
                ) : (
                  <ActionButton op="identity.account.disable" subject={name} icon={<UserX aria-hidden className="size-3.5" />} question={t("identity.disableQuestion", { name })} onRun={() => void act(() => source.setDisabled(name, true), t("identity.disabled", { name }))}>
                    {t("identity.disable")}
                  </ActionButton>
                )}
                <ActionButton op="identity.account.delete" subject={name} variant="danger" icon={<Trash2 aria-hidden className="size-3.5" />} question={t("identity.deleteQuestion", { name })} onRun={() => void act(() => source.deleteAccount(name), t("identity.deleted", { name }), close)}>
                  {t("identity.delete")}
                </ActionButton>
              </div>
            </>
          );
        }}
      </ResourceView>
    </InspectorContent>
  );
}
