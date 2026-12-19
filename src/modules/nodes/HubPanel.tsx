import { queryKeys, useActionMutation } from "../../api";
import { useState } from "react";
import { ShieldOff } from "lucide-react";
import { MetricIcon } from "../../components/visual";
import { useI18n } from "../../i18n/i18n-context";
import { Badge } from "../../components/base/Badge";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { TextField } from "../../components/base/TextField";
import { Disclosure } from "../../components/base/Disclosure";
import { ActionButton } from "../../components/composite/ActionButton";
import { FingerprintText } from "../../components/composite/FingerprintText";
import type { HubStatus } from "./source";
import { useSources } from "../../app/sources-context";

/** Hub 状态条：启用时收紧为单行横向态势条，未启用时提供紧凑的启用表单。 */
export function HubPanel({ status }: { status: HubStatus }) {
  const { t } = useI18n();
  const source = useSources().nodes;
  const enableHub = useActionMutation({
    mutationFn: () =>
      source.enableHub({
        heartbeatSec: Math.max(5, Number(heartbeat) || 30),
        offlineSec: Math.max(15, Number(offline) || 90),
        listen: listen.trim(),
      }),
    success: () => t("nodes.hub.enabled"),
    invalidate: [queryKeys.hub.nodes.all],
  });
  const disableHub = useActionMutation({
    mutationFn: () => source.disableHub(),
    success: () => t("nodes.hub.disabled"),
    invalidate: [queryKeys.hub.nodes.all],
  });
  const on = status.mode === "on";
  const [listen, setListen] = useState(status.hubEndpoint || ":7443");
  const [heartbeat, setHeartbeat] = useState(String(status.heartbeatSec || 30));
  const [offline, setOffline] = useState(String(status.offlineSec || 90));

  const enable = async () => {
    await enableHub.run();
  };
  const disable = async () => {
    await disableHub.run();
  };

  if (on) {
    return (
      <section
        aria-label={t("nodes.hub.title")}
        className="hairline-top flex flex-col gap-2 rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) px-4 py-2.5 shadow-(--card-shadow) backdrop-blur-(--surface-blur)"
      >
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-fg">
              <MetricIcon kind="hub" tinted size="xs" />
              {t("nodes.hub.title")}
            </span>
            <Badge tone="success" dot live>
              {t("nodes.hub.modeOn")}
            </Badge>
            {status.nodeId ? (
              <span className="font-mono text-fg-secondary">
                {t("nodes.hub.nodeId")} · {status.nodeId}
              </span>
            ) : null}
            <span className="hidden h-3 w-px bg-line-subtle narrow:inline-block" aria-hidden />
            <span className="text-fg-tertiary">
              {t("nodes.hub.endpoint")}: <span className="font-mono text-fg-secondary">{status.hubEndpoint || "—"}</span>
            </span>
            <span className="text-fg-tertiary">
              {t("nodes.hub.heartbeat")} {t("nodes.hub.seconds", { n: status.heartbeatSec })} / {t("nodes.hub.offlineAfter")}{" "}
              {t("nodes.hub.seconds", { n: status.offlineSec })}
            </span>
          </div>
          <ActionButton
            op="node.hub.disable"
            variant="danger"
            question={t("nodes.hub.disableQuestion")}
            onRun={() => void disable()}
            icon={<ShieldOff aria-hidden className="size-3.5" />}
          >
            {t("nodes.hub.disable")}
          </ActionButton>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 border-t border-line-subtle pt-1.5 text-xs text-fg-tertiary">
          <span>{t("nodes.hub.caFingerprint")}:</span>
          <FingerprintText value={status.caFingerprint} />
        </div>
      </section>
    );
  }

  return (
    <Card as="section" className="hairline-top">
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <MetricIcon kind="hub" tinted size="sm" />
            {t("nodes.hub.title")}
            <Badge tone="neutral" dot>
              {t("nodes.hub.modeOff")}
            </Badge>
          </span>
        }
        actions={
          <ActionButton op="node.hub.enable" variant="primary" onRun={() => void enable()}>
            {t("nodes.hub.enable")}
          </ActionButton>
        }
      />
      <CardBody className="flex flex-col gap-3">
        <div className="grid grid-cols-1 gap-3 narrow:grid-cols-2">
          <TextField label={t("nodes.hub.listen")} mono value={listen} onChange={(e) => setListen(e.target.value)} description={t("nodes.hub.listenHint")} />
          <div className="flex items-end">
            <Disclosure summary={t("nodes.hub.advanced")} hint={t("nodes.hub.seconds", { n: heartbeat }) + " · " + t("nodes.hub.offlineAfter")}>
              <div className="grid grid-cols-2 gap-3">
                <TextField label={t("nodes.hub.heartbeat")} type="number" value={heartbeat} onChange={(e) => setHeartbeat(e.target.value)} />
                <TextField label={t("nodes.hub.offlineAfter")} type="number" value={offline} onChange={(e) => setOffline(e.target.value)} />
              </div>
            </Disclosure>
          </div>
        </div>
      </CardBody>
    </Card>
  );
}
