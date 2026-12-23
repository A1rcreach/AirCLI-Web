import { useState } from "react";
import { Link2, Unlink } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Badge } from "../../components/base/Badge";
import { Select } from "../../components/base/Select";
import { ActionButton } from "../../components/composite/ActionButton";
import { DetailSection } from "../../components/composite/DetailSection";
import { ResourceView } from "../../components/composite/ResourceView";
import { TableSkeleton } from "../../primitive/loading";
import { queryKeys, useActionMutation, useDomainQuery } from "../../api";
import { useSources } from "../../app/sources-context";
import { useAvailability } from "../../access";

/** 控制台账号绑定：把控制面身份账号与当前宿主机用户做一对一绑定/解绑。 */
export function HostUserBindingSection({ hostUser }: { hostUser: string }) {
  const { t } = useI18n();
  const identity = useSources().identity;
  const listAvail = useAvailability("identity.account.list");
  const canList = listAvail.state === "available";
  const accountsQuery = useDomainQuery(queryKeys.hub.identity.accounts, (signal) => identity.accounts(signal), { enabled: canList });

  const [selectedAccount, setSelectedAccount] = useState("");

  const bindMutation = useActionMutation({
    mutationFn: (accountName: string) => identity.bindHost(accountName, hostUser),
    success: (_data, accountName) => t("hostUsers.binding.boundToast", { account: accountName }),
    invalidate: [queryKeys.hub.identity.accounts],
    onSuccess: () => setSelectedAccount(""),
  });

  const unbindMutation = useActionMutation({
    mutationFn: (accountName: string) => identity.unbindHost(accountName),
    success: (_data, accountName) => t("hostUsers.binding.unboundToast", { account: accountName }),
    invalidate: [queryKeys.hub.identity.accounts],
  });

  if (!canList) return null;

  return (
    <DetailSection title={t("hostUsers.binding.title")} icon={<Link2 aria-hidden />}>
      <ResourceView resource={accountsQuery} skeleton={<TableSkeleton rows={2} />}>
        {(accounts) => {
          const bound = accounts.filter((a) => a.host === hostUser);
          const bindable = accounts.filter((a) => !a.host && !a.disabled);
          const chosen = bindable.some((a) => a.name === selectedAccount) ? selectedAccount : "";

          return (
            <div className="flex flex-col gap-4">
              {bound.length > 0 ? (
                <div className="divide-y divide-line-subtle">
                  {bound.map((acc) => (
                    <div key={acc.name} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="font-mono text-sm font-medium text-fg">{acc.name}</span>
                        {acc.roles.map((r) => (
                          <Badge key={r} tone="neutral">
                            {r}
                          </Badge>
                        ))}
                      </div>
                      <ActionButton
                        op="identity.account.unbind"
                        resource={acc.name}
                        size="sm"
                        variant="ghost"
                        icon={<Unlink aria-hidden className="size-3.5" />}
                        onRun={() => void unbindMutation.run(acc.name)}
                      >
                        {t("hostUsers.binding.unbind")}
                      </ActionButton>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-fg-tertiary">{t("hostUsers.binding.none")}</p>
              )}

              <div className="flex flex-col gap-2.5 border-t border-line-subtle pt-3 narrow:flex-row narrow:items-end">
                <div className="min-w-0 flex-1">
                  <Select
                    label={t("hostUsers.binding.selectLabel")}
                    placeholder={t("hostUsers.binding.placeholder")}
                    value={chosen}
                    onValueChange={setSelectedAccount}
                    disabled={bindable.length === 0}
                    options={bindable.map((a) => ({ value: a.name, label: a.name }))}
                  />
                </div>
                <ActionButton
                  op="identity.account.bind"
                  resource={chosen}
                  variant="secondary"
                  size="md"
                  blocked={chosen ? undefined : t("hostUsers.binding.needAccount")}
                  onRun={() => {
                    if (chosen) void bindMutation.run(chosen);
                  }}
                >
                  {t("hostUsers.binding.bind")}
                </ActionButton>
              </div>
            </div>
          );
        }}
      </ResourceView>
    </DetailSection>
  );
}
