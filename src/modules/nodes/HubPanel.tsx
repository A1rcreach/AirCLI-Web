import { useState } from "react";
import { Copy, Radio, ShieldOff, ShieldCheck } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { TextField } from "../../components/base/TextField";
import { Disclosure } from "../../components/base/Disclosure";
import { ActionButton } from "../../components/composite/ActionButton";
import { Fields } from "../../components/composite/Fields";
import { useRunAction } from "../../components/composite/run-action";
import type { HubStatus } from "./source";
import { useNodesSource } from "./nodes-source-context";

/** Hub 状态条：模式、CA 指纹、启停。 */
export function HubPanel({ status, onChanged }: { status: HubStatus; onChanged: () => void }) {
  const { t } = useI18n();
  const source = useNodesSource();
  const run = useRunAction();
  const on = status.mode === "on";
  const [listen, setListen] = useState(status.hubEndpoint || ":7443");
  const [heartbeat, setHeartbeat] = useState(String(status.heartbeatSec || 30));
  const [offline, setOffline] = useState(String(status.offlineSec || 90));
  const [copied, setCopied] = useState(false);

  const enable = async () => {
    if (
      await run(
        () =>
          source.enableHub({
            heartbeatSec: Math.max(5, Number(heartbeat) || 30),
            offlineSec: Math.max(15, Number(offline) || 90),
            listen: listen.trim(),
          }),
        t("nodes.hub.enabled"),
      )
    ) {
      onChanged();
    }
  };
  const disable = async () => {
    if (await run(() => source.disableHub(), t("nodes.hub.disabled"))) onChanged();
  };

  return (
    <Card as="section" className="relative overflow-hidden border-accent/20 bg-linear-to-br from-accent-soft/40 via-surface to-surface">
      <div aria-hidden className="pointer-events-none absolute -right-8 -top-8 size-40 rounded-full bg-accent/10 blur-3xl" />
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            {on ? <ShieldCheck aria-hidden className="size-4 text-state-success" /> : <Radio aria-hidden className="size-4 text-fg-tertiary" />}
            {t("nodes.hub.title")}
          </span>
        }
        actions={
          on ? (
            <ActionButton op="node.hub.disable" variant="danger" question={t("nodes.hub.disableQuestion")} onRun={() => void disable()} icon={<ShieldOff aria-hidden className="size-3.5" />}>
              {t("nodes.hub.disable")}
            </ActionButton>
          ) : null
        }
      />
      <CardBody className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone={on ? "success" : "neutral"} dot live={on}>
            {on ? t("nodes.hub.modeOn") : t("nodes.hub.modeOff")}
          </Badge>
          {status.nodeId ? (
            <span className="font-mono text-xs text-fg-secondary">
              {t("nodes.hub.nodeId")} · {status.nodeId}
            </span>
          ) : null}
        </div>
        {on ? (
          <Fields
            items={[
              [t("nodes.hub.endpoint"), status.hubEndpoint || "—", { mono: true }],
              [
                t("nodes.hub.caFingerprint"),
                status.caFingerprint ? (
                  <span key="fp" className="inline-flex items-center gap-2 font-mono text-xs">
                    <span className="break-all">{status.caFingerprint}</span>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Copy aria-hidden className="size-3.5" />}
                      onClick={() => void navigator.clipboard?.writeText(status.caFingerprint).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}
                    >
                      {copied ? t("common.copied") : t("common.copy")}
                    </Button>
                  </span>
                ) : (
                  "—"
                ),
              ],
              [t("nodes.hub.heartbeat"), t("nodes.hub.seconds", { n: status.heartbeatSec })],
              [t("nodes.hub.offlineAfter"), t("nodes.hub.seconds", { n: status.offlineSec })],
            ]}
          />
        ) : (
          <div className="flex flex-col gap-4">
            <TextField label={t("nodes.hub.listen")} mono value={listen} onChange={(e) => setListen(e.target.value)} description={t("nodes.hub.listenHint")} />
            <Disclosure summary={t("nodes.hub.advanced")} hint={t("nodes.hub.seconds", { n: heartbeat }) + " · " + t("nodes.hub.offlineAfter")}>
              <div className="grid grid-cols-1 gap-3 narrow:grid-cols-2">
                <TextField label={t("nodes.hub.heartbeat")} type="number" value={heartbeat} onChange={(e) => setHeartbeat(e.target.value)} />
                <TextField label={t("nodes.hub.offlineAfter")} type="number" value={offline} onChange={(e) => setOffline(e.target.value)} />
              </div>
            </Disclosure>
            <div>
              <ActionButton op="node.hub.enable" variant="primary" onRun={() => void enable()}>
                {t("nodes.hub.enable")}
              </ActionButton>
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
