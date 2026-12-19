import { useQuery } from "@tanstack/react-query";
import { Key } from "lucide-react";
import { useAppClient, queryKeys, useActionMutation } from "../../api";
import { useI18n } from "../../i18n/i18n-context";
import { OrbitalLoader } from "../../brand";
import { Badge } from "../../components/base/Badge";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { ActionButton } from "../../components/composite/ActionButton";
import { EmptyState } from "../../components/composite/EmptyState";
import { ErrorCallout } from "../../components/composite/ErrorCallout";
import { Time } from "../../components/composite/Time";
import { useNow } from "../../primitive/time";
import type { SSOSessionInfo } from "../../contract/contract";

export function SsoSessionsTab() {
  const { t } = useI18n();
  const client = useAppClient();
  const now = useNow();
  const revokeSession = useActionMutation({
    mutationFn: (idHash: string) => client.call("sso.session.revoke", { id_hash: idHash }),
    success: () => t("sso.session.revoked"),
    invalidate: [queryKeys.hub.sso.sessions],
  });

  const { data: sessions = [], isLoading, error, refetch } = useQuery<SSOSessionInfo[]>({
    queryKey: queryKeys.hub.sso.sessions,
    queryFn: () => client.call("sso.session.list"),
  });

  return (
    <Card>
      <CardHeader title={t("sso.tab.sessions")} description={t("sso.session.desc")} />
      <CardBody>
        {error ? (
          <ErrorCallout error={error} onRetry={() => void refetch()} />
        ) : isLoading ? (
          <div className="flex min-h-32 items-center justify-center"><OrbitalLoader size={40} label={t("state.loading")} /></div>
        ) : sessions.length === 0 ? (
          <EmptyState icon={<Key aria-hidden className="size-5" />} title={t("sso.session.empty")} description={t("sso.session.emptyDesc")} />
        ) : (
          <div className="flex flex-col divide-y divide-line-subtle">
            {sessions.map((s) => (
              <div key={s.id_hash} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-medium text-fg">{s.username}</span>
                    {s.groups.map((g) => (
                      <Badge key={g} tone="neutral">
                        {g}
                      </Badge>
                    ))}
                  </div>
                  <p className="mt-1 font-mono text-2xs text-fg-tertiary">
                    {s.id_hash.slice(0, 12)} · {t("sso.session.expires")} <Time ts={s.expires_at * 1000} now={now} />
                  </p>
                </div>
                <ActionButton
                  op="sso.session.revoke"
                  variant="danger"
                  question={t("sso.session.confirmRevoke")}
                  onRun={() =>
                    void revokeSession.run(s.id_hash)
                  }
                >
                  {t("action.revoke")}
                </ActionButton>
              </div>
            ))}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
