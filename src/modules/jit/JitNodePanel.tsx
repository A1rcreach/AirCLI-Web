import { HairlineMeter } from "../../components/visual";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Clock, KeyRound, ShieldAlert, Trash2 } from "lucide-react";
import { useAppClient, queryKeys, useActionMutation } from "../../api";
import { useI18n } from "../../i18n/i18n-context";
import { useNow } from "../../primitive/time";
import { Badge } from "../../components/base/Badge";
import { TextField } from "../../components/base/TextField";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { ActionButton } from "../../components/composite/ActionButton";
import { OrbitalLoader } from "../../brand";
import { StatBand } from "../../components/composite/StatBand";
import { EmptyState } from "../../components/composite/EmptyState";
import { ErrorCallout } from "../../components/composite/ErrorCallout";
import { Time } from "../../components/composite/Time";
import type { JITGrantInfo } from "../../contract/contract";

const TTL_PRESETS = [
  { label: "5m", value: 300 },
  { label: "15m", value: 900 },
  { label: "30m", value: 1800 },
  { label: "60m", value: 3600 },
] as const;

function fmtRemaining(sec: number): string {
  if (sec <= 0) return "0s";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${String(s).padStart(2, "0")}s` : `${s}s`;
}

export function JitNodePanel({ nodeId }: { nodeId: string }) {
  const { t } = useI18n();
  const client = useAppClient();
  const nowSec = Math.floor(useNow(1000) / 1000);

  const [hostUser, setHostUser] = useState("root");
  const [reason, setReason] = useState("");
  const [ttl, setTtl] = useState<number>(900);

  const { data: grants = [], isLoading, error, refetch } = useQuery<JITGrantInfo[]>({
    queryKey: queryKeys.hub.jit.grants(nodeId),
    queryFn: async () => {
      const res = await client.call("jit.grant.list", { node_id: nodeId });
      return Array.isArray(res) ? res : [];
    },
    enabled: Boolean(nodeId),
  });

  const requestGrant = useActionMutation({
    mutationFn: (user: string) =>
      client.call("jit.grant.request", {
        node_id: nodeId,
        host_user: user,
        ttl_seconds: ttl,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      }),
    success: (_res, user) => t("jit.requested", { user }),
    invalidate: [queryKeys.hub.jit.grants(nodeId)],
    onSettled: () => setReason(""),
  });
  const revokeGrant = useActionMutation({
    mutationFn: (grant: JITGrantInfo) => client.call("jit.grant.revoke", { id: grant.id }),
    success: () => t("jit.revoked"),
    invalidate: [queryKeys.hub.jit.grants(nodeId)],
  });

  const handleRequest = async () => {
    const user = hostUser.trim();
    if (!user) return;
    await requestGrant.run(user);
  };

  const handleRevoke = async (grant: JITGrantInfo) => {
    await revokeGrant.run(grant);
  };

  const activeCount = grants.filter((g) => g.state === "active" && g.expires_at > nowSec).length;
  const revokedCount = grants.filter((g) => g.state === "revoked").length;
  const expiredCount = Math.max(0, grants.length - activeCount - revokedCount);
  const stats = [
    { key: "active", label: t("jit.state.active"), value: activeCount, tone: activeCount > 0 ? "text-state-success" : "text-fg-tertiary" },
    { key: "revoked", label: t("jit.state.revoked"), value: revokedCount, tone: revokedCount > 0 ? "text-state-danger" : "text-fg-tertiary" },
    { key: "expired", label: t("jit.state.expired"), value: expiredCount, tone: "text-fg-secondary" },
    { key: "total", label: t("jit.list.title"), value: grants.length, tone: "text-accent-fg" },
  ];

  return (
    <div className="flex flex-col gap-5">
      <StatBand label={t("jit.list.title")} stats={stats} className="material-glass hairline-top rounded-xl shadow-floating" />
      <Card className="surface-hero surface-chamfer-sm hairline-top">
        <CardHeader title={t("jit.request.title")} description={t("jit.request.desc")} />
        <CardBody className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 narrow:grid-cols-2">
            <TextField
              label={t("jit.field.hostUser")}
              value={hostUser}
              onChange={(e) => setHostUser(e.target.value)}
              placeholder="root"
            />
            <TextField
              label={t("jit.field.reason")}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t("jit.field.reasonPlaceholder")}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-fg-tertiary">{t("jit.field.ttl")}</span>
              <div className="inline-flex rounded-lg border border-line-subtle bg-inset p-0.5">
                {TTL_PRESETS.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setTtl(p.value)}
                    className={`rounded-md px-2.5 py-1 font-mono text-xs transition-colors ${
                      ttl === p.value ? "bg-(--card-bg) font-medium text-fg shadow-(--card-shadow)" : "text-fg-tertiary hover:text-fg"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
            <ActionButton
              op="jit.grant.request"
              resource={nodeId}
              variant="primary"
              blocked={!hostUser.trim() ? t("jit.field.hostUserRequired") : undefined}
              icon={<KeyRound aria-hidden className="size-3.5" />}
              question={t("jit.confirm.request", { node: nodeId, user: hostUser.trim() || "root" })}
              onRun={() => void handleRequest()}
            >
              {t("jit.action.request")}
            </ActionButton>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t("jit.list.title")} description={t("jit.list.desc", { node: nodeId })} />
        <CardBody>
          {error ? (
            <ErrorCallout error={error} onRetry={() => void refetch()} />
          ) : isLoading ? (
            <div className="flex min-h-32 items-center justify-center"><OrbitalLoader size={40} label={t("state.loading")} /></div>
          ) : grants.length === 0 ? (
            <EmptyState
              icon={<ShieldAlert aria-hidden className="size-5" />}
              title={t("jit.empty.title")}
              description={t("jit.empty.desc")}
            />
          ) : (
            <div className="flex flex-col divide-y divide-line-subtle">
              {grants.map((g) => {
                const remaining = Math.max(0, g.expires_at - nowSec);
                const isActive = g.state === "active" && remaining > 0;
                const pct = isActive && g.ttl_seconds > 0 ? Math.min(100, Math.round((remaining / g.ttl_seconds) * 100)) : 0;
                return (
                  <div key={g.id} data-state={isActive ? "active" : g.state} className={isActive ? "my-1.5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-accent/35 bg-accent-soft/20 px-3 py-3" : "flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"}>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-medium text-fg">{g.host_user}</span>
                        <Badge tone={isActive ? "success" : g.state === "revoked" ? "danger" : "neutral"}>
                          {isActive ? t("jit.state.active") : g.state === "revoked" ? t("jit.state.revoked") : t("jit.state.expired")}
                        </Badge>
                        <span className="font-mono text-xs text-fg-tertiary">{g.account}</span>
                      </div>
                      {g.reason ? <p className="mt-1 text-xs text-fg-secondary">{g.reason}</p> : null}
                      <div className="mt-1.5 flex flex-wrap items-center gap-3 text-2xs text-fg-tertiary">
                        <span>
                          {t("jit.grantedAt")} <Time ts={g.granted_at * 1000} now={nowSec * 1000} />
                        </span>
                        {isActive ? (
                          <span className="inline-flex items-center gap-1.5 font-mono text-accent-fg">
                            <Clock aria-hidden className="size-3" />
                            {fmtRemaining(remaining)}
                            <HairlineMeter className="w-20" value={pct} tone={pct <= 20 ? "warning" : "accent"} size="xs" label={g.host_user} />
                          </span>
                        ) : null}
                      </div>
                    </div>
                    {isActive ? (
                      <ActionButton
                        op="jit.grant.revoke"
                        variant="danger"
                        icon={<Trash2 aria-hidden className="size-3.5" />}
                        question={t("jit.confirm.revoke", { user: g.host_user })}
                        onRun={() => void handleRevoke(g)}
                      >
                        {t("jit.action.revoke")}
                      </ActionButton>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
