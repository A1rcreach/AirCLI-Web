import { useCallback, useState } from "react";
import { ChevronRight, IdCard, MonitorSmartphone, ScrollText, Shield, Trash2, UserCheck, UserX } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";

import { InspectorContent } from "../../layout/InspectorContent";
import { Fields } from "../../components/composite/Fields";
import { DangerZone, DetailSection } from "../../components/composite/DetailSection";
import { ResourceView } from "../../components/composite/ResourceView";
import { ActionButton } from "../../components/composite/ActionButton";
import { useListDetail } from "../../components/composite/list-detail";
import { Select } from "../../components/base/Select";
import { TextField } from "../../components/base/TextField";
import { Badge } from "../../components/base/Badge";
import { useDomainQuery, useActionMutation, queryKeys } from "../../api";
import { useSources } from "../../app/sources-context";
import { useAvailability } from "../../access";
import { unixSeconds, useNow } from "../../primitive/time";
import { AppLink, useNavigation } from "../../routing";
import { useAccessState } from "../../access";
import { SessionList } from "../../session/SessionList";
import { AccountStateBadge } from "./labels";
import { accountState, type AccountSearch } from "./model";

/** /identity/accounts/$account：账号详情。改角色、停用、删除都是高危写（确认档由后端给）；密码与 TOTP 只显示状态。 */
export function AccountDetail({ name, search }: { name: string; search: AccountSearch }) {
  const { t, format } = useI18n();
  const source = useSources().identity;
  useListDetail(name);
  const now = useNow();
  const { navigate } = useNavigation();
  // 列表已经有全部字段；详情重读一次全表（没有 show op），写操作后与列表一起刷新
  const accounts = useDomainQuery(queryKeys.hub.identity.accounts, (signal) => source.accounts(signal));
  const roles = useDomainQuery(queryKeys.hub.identity.roles, (signal) => source.roles(signal));
  const [adding, setAdding] = useState("");
  const [hostInput, setHostInput] = useState("");
  const canBind = useAvailability("identity.account.bind", name).state === "available";
  // 自己的会话只在设置页“我的登录会话”里管理，这里只管别人的
  const self = useAccessState().snapshot?.account === name;
  const close = useCallback(() => void navigate({ to: "/governance/identity/accounts", search: { ...search } }), [navigate, search]);
  // 账号的各项写操作共用一条管道：成功后精准失效账号列表缓存（列表与详情共用同一查询）
  const accountAction = useActionMutation<{ ok: true }, { exec: () => Promise<void>; done: string; after?: () => void }>({
    mutationFn: async ({ exec }) => {
      await exec();
      return { ok: true };
    },
    success: (_d, { done }) => done,
    invalidate: [queryKeys.hub.identity.accounts],
    onSuccess: (_d, { after }) => after?.(),
  });
  const act = (exec: () => Promise<void>, done: string, after?: () => void) => accountAction.run({ exec, done, after });
  return (
    <InspectorContent title={name} onClose={close}>
      <ResourceView resource={accounts}>
        {(all) => {
          const a = all.find((x) => x.name === name);
          if (!a) return <p className="text-sm text-fg-tertiary">{t("identity.accountGone", { name })}</p>;
          const addable = roles.data ? roles.data.map((r) => r.name).filter((r) => !a.roles.includes(r)) : [];
          const pick = addable.includes(adding) ? adding : (addable[0] ?? "");
          return (
            <>
              {/* 摘要：首字母头像 + 名字 + 状态胶囊 */}
              <header className="flex items-center gap-3">
                <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-accent-soft font-mono text-base font-medium uppercase text-accent-fg ring-1 ring-accent/30">
                  {a.name.slice(0, 1)}
                </span>
                <div className="flex min-w-0 flex-col gap-1.5">
                  <p className="truncate text-base font-medium text-fg">{a.name}</p>
                  <div className="flex flex-wrap gap-1.5">
                    <AccountStateBadge state={accountState(a, now)} />
                    {a.totp ? <Badge tone="success">{t("identity.totp.on")}</Badge> : null}
                  </div>
                </div>
              </header>
              <DetailSection title={t("identity.group.profile")} icon={<IdCard aria-hidden />}>
                <Fields
                  items={[
                    [t("identity.col.host"), a.host ? a.host + (a.hostUid !== null ? " · uid " + a.hostUid : "") : t("identity.hostNone"), { mono: Boolean(a.host) }],
                    [t("identity.password"), a.password ? t("identity.password.set") : t("identity.password.unset")],
                    [t("identity.col.totp"), a.totp ? t("identity.totp.on") : t("identity.totp.off")],
                    ...(a.lockedUntil > now ? [[t("identity.lockedUntil"), format.dateTime(unixSeconds(a.lockedUntil)) + " · " + format.relative(unixSeconds(a.lockedUntil), now)] as const] : []),
                    [t("identity.col.created"), format.dateTime(unixSeconds(a.createdAt)), { mono: true }],
                    ...(a.note ? [[t("identity.create.note"), a.note] as const] : []),
                  ]}
                />
                {a.host ? (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3">
                    <span className="text-xs text-fg-tertiary">{t("identity.binding.hint")}</span>
                    <ActionButton
                      op="identity.account.unbind"
                      resource={name}
                      size="sm"
                      variant="ghost"
                      onRun={() => void act(() => source.unbindHost(name), t("identity.binding.unboundToast", { account: name }))}
                    >
                      {t("identity.binding.unbind")}
                    </ActionButton>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-col gap-2 border-t border-line-subtle pt-3">
                    <div className="flex items-end gap-2">
                      <div className="min-w-0 flex-1">
                        <TextField
                          label={t("identity.col.host")}
                          mono
                          value={hostInput}
                          onChange={(e) => setHostInput(e.target.value)}
                          placeholder={t("identity.binding.placeholder")}
                        />
                      </div>
                      <ActionButton
                        op="identity.account.bind"
                        resource={name}
                        size="sm"
                        variant="secondary"
                        blocked={canBind && !hostInput.trim() ? t("identity.binding.needHost") : undefined}
                        onRun={() => {
                          const target = hostInput.trim();
                          if (target) void act(() => source.bindHost(name, target), t("identity.binding.boundToast", { account: name, host: target }), () => setHostInput(""));
                        }}
                      >
                        {t("identity.binding.bind")}
                      </ActionButton>
                    </div>
                    <p className="text-xs text-fg-tertiary">{t("identity.binding.hint")}</p>
                  </div>
                )}
              </DetailSection>
              <DetailSection title={t("identity.col.roles")} icon={<Shield aria-hidden />} aside={<span className="font-mono">{a.roles.length}</span>}>
                <p className="mb-2.5 text-xs text-fg-tertiary">{t("identity.rolesUnion")}</p>
                <ul className="flex flex-col gap-1.5">
                  {a.roles.map((r) => (
                    <li key={r} className="flex min-h-11 items-center justify-between gap-2 rounded-md border border-line-subtle bg-inset py-1 pl-3 pr-1">
                      <AppLink to="/governance/identity/roles/$role" params={{ role: r }} className="min-w-0 truncate font-mono text-sm text-fg hover:underline">
                        {r}
                      </AppLink>
                      <ActionButton op="access.grant.revoke" variant="ghost" question={t("identity.role.removeQuestion", { role: r, name })} onRun={() => void act(() => source.removeRole(name, r), t("identity.role.removed", { role: r, name }))}>
                        {t("identity.role.remove")}
                      </ActionButton>
                    </li>
                  ))}
                  {a.roles.length === 0 ? <li className="text-sm text-fg-tertiary">{t("identity.noRoles")}</li> : null}
                </ul>
                {addable.length ? (
                  <div className="mt-3 flex items-end gap-2 border-t border-line-subtle pt-3">
                    <div className="min-w-0 flex-1">
                      <Select label={t("identity.role.add")} value={pick} onValueChange={setAdding} options={addable.map((r) => ({ value: r, label: r }))} />
                    </div>
                    <ActionButton op="access.grant.create" question={t("identity.role.addQuestion", { role: pick, name })} onRun={() => void act(() => source.addRole(name, pick), t("identity.role.added", { role: pick, name }), () => setAdding(""))}>
                      {t("identity.role.addButton")}
                    </ActionButton>
                  </div>
                ) : null}
              </DetailSection>
              <DetailSection title={t("identity.session.title")} icon={<MonitorSmartphone aria-hidden />}>
                {self ? (
                  <p className="text-sm text-fg-tertiary">
                    {t("identity.session.selfNote")}{" "}
                    <AppLink to="/governance/settings/$category" params={{ category: "sessions" }} className="text-accent-fg hover:underline">
                      {t("identity.session.selfLink")}
                    </AppLink>
                  </p>
                ) : (
                  <SessionList account={name} label={t("identity.session.label", { name })} />
                )}
              </DetailSection>
              <AppLink to="/governance/audit" search={{ account: name }} className="flex min-h-11 items-center gap-2 rounded-lg border border-line-subtle px-3.5 text-sm text-fg-secondary transition-colors duration-fast hover:border-line hover:text-fg">
                <ScrollText aria-hidden className="size-4 text-accent-fg" />
                <span className="flex-1">{t("identity.auditLink")}</span>
                <ChevronRight aria-hidden className="size-4 text-fg-tertiary" />
              </AppLink>
              <DangerZone title={t("identity.danger.title")} description={t("identity.danger.accountHint")}>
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
              </DangerZone>
            </>
          );
        }}
      </ResourceView>
    </InspectorContent>
  );
}
