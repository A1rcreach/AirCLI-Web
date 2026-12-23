import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, RefreshCw, ShieldCheck, UserRound } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { PageScaffold } from "../../layout/PageScaffold";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { ActionButton } from "../../components/composite/ActionButton";
import { DangerZone, DetailSection } from "../../components/composite/DetailSection";
import { Fields } from "../../components/composite/Fields";
import { ResourceView } from "../../components/composite/ResourceView";
import { TableSkeleton } from "../../primitive/loading";
import { queryKeys, queryMatchers, useActionMutation, useHostQuery } from "../../api";
import { useSources } from "../../app/sources-context";
import { useAvailability } from "../../access";
import { NoAccessPage } from "../../access/ui";
import { useNodeScope } from "../../node-scope";
import { buildHostPath, useCurrentHostId, useNavigation } from "../../routing";
import { canGrantSudo, canRevokeSudo, canToggleLogin, hostUserKindKey } from "./model";
import { HostUserBindingSection } from "./HostUserBindingSection";
import { HostUserSshKeysSection } from "./HostUserSshKeysSection";
import type { HostUser } from "./source";

/** /hosts/$hostId/users/$name：单主机用户详情页，聚合基本信息、登录/sudo 权限、SSH 密钥与控制台绑定。 */
export function HostUserDetailPage({ name }: { name: string }) {
  const { t } = useI18n();
  const source = useSources().hostUsers;
  const hostId = useCurrentHostId();
  const { nodeId } = useNodeScope();
  const { navigatePath } = useNavigation();
  const queryClient = useQueryClient();

  const showAvail = useAvailability("host_user.show", name);
  const keysAvail = useAvailability("sshkey.list", name);

  const canShowUser = showAvail.state === "available";
  const canListKeys = keysAvail.state === "available";

  const detail = useHostQuery<HostUser>(
    (n) => queryKeys.host.users.detail(n, name),
    (signal) => source.show(name, signal),
    {
      enabled: canShowUser,
      placeholderData: (prev) => {
        if (prev) return prev;
        const cached = queryClient.getQueryData<readonly HostUser[]>(queryKeys.host.users.list(nodeId));
        return cached?.find((u) => u.name === name);
      },
    },
  );

  const invalidateUser = [queryMatchers.hostUsers];

  const enableUser = useActionMutation({
    mutationFn: () => source.enable(name),
    success: () => t("hostUsers.enabledToast", { name }),
    invalidate: invalidateUser,
  });

  const disableUser = useActionMutation({
    mutationFn: () => source.disable(name),
    success: () => t("hostUsers.disabledToast", { name }),
    invalidate: invalidateUser,
  });

  const grantSudo = useActionMutation({
    mutationFn: () => source.grantSudo(name),
    success: () => t("hostUsers.sudoGrantedToast", { name }),
    invalidate: invalidateUser,
  });

  const revokeSudo = useActionMutation({
    mutationFn: () => source.revokeSudo(name),
    success: () => t("hostUsers.sudoRevokedToast", { name }),
    invalidate: invalidateUser,
  });

  const deleteUser = useActionMutation({
    mutationFn: () => source.remove(name),
    success: () => t("hostUsers.deletedToast", { name }),
    invalidate: [queryMatchers.hostUsers, queryMatchers.hostGroups],
    onSuccess: () => navigatePath(buildHostPath(hostId, "/users")),
  });

  if (showAvail.state === "pending" && keysAvail.state === "pending") {
    return <div aria-busy className="flex-1" aria-label={t("access.pending")} />;
  }

  if (showAvail.state === "unavailable" && keysAvail.state === "unavailable") {
    return <NoAccessPage title={t("module.hostUsers")} op="host_user.show" cause={showAvail.cause} />;
  }

  const user = detail.data;

  return (
    <PageScaffold
      title={name}
      eyebrow={t("module.hostUsers")}
      regionLabel={name}
      meta={
        user ? (
          <span className="flex flex-wrap items-center gap-1.5">
            {user.disabled ? <Badge tone="warning">{t("hostUsers.disabled")}</Badge> : <Badge tone="success">{t("hostUsers.enabled")}</Badge>}
            {user.has_sudo ? <Badge tone="accent">{t("hostUsers.hasSudo")}</Badge> : null}
            {user.manageable ? <Badge>{t("hostUsers.manageable")}</Badge> : <Badge tone="neutral">{user.deny || t("hostUsers.unmanaged")}</Badge>}
          </span>
        ) : undefined
      }
      actions={
        <>
          <Button
            variant="ghost"
            size="sm"
            icon={<ArrowLeft aria-hidden className="size-3.5" />}
            onClick={() => navigatePath(buildHostPath(hostId, "/users"))}
          >
            {t("hostUsers.backToList")}
          </Button>
          {canShowUser ? (
            <Button variant="ghost" size="sm" icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={() => void detail.reload()}>
              {t("common.refresh")}
            </Button>
          ) : null}
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {canShowUser ? (
          <ResourceView resource={detail} skeleton={<TableSkeleton rows={4} />}>
            {(u) => {
              const kindKey = hostUserKindKey(u.kind);
              const showGrant = canGrantSudo(u);
              const showRevoke = canRevokeSudo(u);
              const showLoginToggle = canToggleLogin(u);

              return (
                <>
                  <DetailSection
                    title={t("hostUsers.detail.profile")}
                    icon={<UserRound aria-hidden />}
                    aside={
                      showLoginToggle ? (
                        u.disabled ? (
                          <ActionButton op="host_user.enable" resource={u.name} size="sm" variant="secondary" onRun={() => void enableUser.run()}>
                            {t("hostUsers.enable")}
                          </ActionButton>
                        ) : (
                          <ActionButton op="host_user.disable" resource={u.name} size="sm" variant="secondary" onRun={() => void disableUser.run()}>
                            {t("hostUsers.disable")}
                          </ActionButton>
                        )
                      ) : undefined
                    }
                  >
                    <Fields
                      items={[
                        [t("hostUsers.col.uid"), String(u.uid), { mono: true }],
                        [t("hostUsers.col.kind"), kindKey ? t(kindKey) : u.kind],
                        [t("hostUsers.col.shell"), u.shell || "—", { mono: Boolean(u.shell) }],
                        [
                          t("hostUsers.detail.groups"),
                          u.groups.length > 0 ? (
                            <span className="flex flex-wrap gap-1">
                              {u.groups.map((g) => (
                                <Badge key={g} mono tone="neutral">
                                  {g}
                                </Badge>
                              ))}
                            </span>
                          ) : (
                            "—"
                          ),
                        ],
                      ]}
                    />
                  </DetailSection>

                  <DetailSection
                    title={t("hostUsers.detail.sudo")}
                    icon={<ShieldCheck aria-hidden />}
                    aside={
                      <span className="flex flex-wrap items-center gap-1.5">
                        {showGrant ? (
                          <ActionButton op="host_user.sudo.grant" resource={u.name} size="sm" variant="secondary" onRun={() => void grantSudo.run()}>
                            {t("hostUsers.grantSudo")}
                          </ActionButton>
                        ) : null}
                        {showRevoke ? (
                          <ActionButton op="host_user.sudo.revoke" resource={u.name} size="sm" variant="danger" onRun={() => void revokeSudo.run()}>
                            {t("hostUsers.revokeSudo")}
                          </ActionButton>
                        ) : null}
                      </span>
                    }
                  >
                    <div className="flex flex-col gap-1.5 text-sm">
                      <div className="flex items-center gap-2">
                        {u.has_sudo ? (
                          <Badge tone="accent">{t("hostUsers.hasSudo")}</Badge>
                        ) : (
                          <Badge tone="neutral">{t("hostUsers.noSudo")}</Badge>
                        )}
                      </div>
                      {u.disabled ? (
                        <p className="text-xs text-fg-tertiary">{t("hostUsers.sudoDisabledHint")}</p>
                      ) : !u.can_sudo && !u.has_sudo ? (
                        <p className="text-xs text-fg-tertiary">{u.sudo_deny || t("hostUsers.sudoNotEligible")}</p>
                      ) : null}
                    </div>
                  </DetailSection>
                </>
              );
            }}
          </ResourceView>
        ) : null}

        {canListKeys ? (
          <HostUserSshKeysSection user={name} canKeys={user?.can_keys} keysDeny={user?.keys_deny} />
        ) : null}

        <HostUserBindingSection hostUser={name} />

        {canShowUser && user?.manageable ? (
          <DangerZone title={t("hostUsers.danger.title")} description={t("hostUsers.danger.desc", { name })}>
            <ActionButton op="host_user.delete" resource={name} variant="danger" onRun={() => void deleteUser.run()}>
              {t("common.delete")}
            </ActionButton>
          </DangerZone>
        ) : null}
      </div>
    </PageScaffold>
  );
}
