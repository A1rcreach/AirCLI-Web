import { useState } from "react";
import { useI18n } from "../../i18n/i18n-context";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { TextField } from "../../components/base/TextField";
import { Disclosure } from "../../components/base/Disclosure";
import { ActionButton } from "../../components/composite/ActionButton";
import { Fields } from "../../components/composite/Fields";
import { FingerprintText } from "../../components/composite/FingerprintText";
import { ResourceView } from "../../components/composite/ResourceView";
import { useDomainQuery, useActionMutation, queryKeys } from "../../api";
import { useSources } from "../../app/sources-context";
import { NodesScaffold } from "./NodesScaffold";
import type { HubStatus } from "./source";

/** 本机登记到别的 Hub（Hub 未启用，但有节点编号与 Hub 地址）。启用 Hub 后本机也会有 node_id，不能据此当成已登记。 */
function isEnrolledElsewhere(s: HubStatus): boolean {
  return s.mode !== "on" && Boolean(s.nodeId) && Boolean(s.hubEndpoint);
}

/** 本机正在作为 Hub 运行。 */
function isLocalHub(s: HubStatus): boolean {
  return s.mode === "on";
}

/** /nodes/enroll：本机加入 Hub（ca_fingerprint 必填）。 */
export function EnrollPage() {
  const { t } = useI18n();
  const source = useSources().fleet;

  const hub = useDomainQuery(queryKeys.hub.fleet.hubStatus, (signal) => source.hubStatus(signal));
  const [endpoint, setEndpoint] = useState("");
  const [caFp, setCaFp] = useState("");
  const [token, setToken] = useState("");
  const [name, setName] = useState("");
  const [labels, setLabels] = useState("");

  const enroll = async () => {
    const labelMap: Record<string, string> = {};
    for (const line of labels.split(/[\n,]/)) {
      const i = line.indexOf("=");
      if (i > 0) labelMap[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
    await source.enroll({
      hubEndpoint: endpoint.trim(),
      caFingerprint: caFp.trim(),
      token: token.trim(),
      name: name.trim(),
      labels: labelMap,
    });
    setToken("");
  };
  const enrollNode = useActionMutation({
    mutationFn: enroll,
    success: () => t("nodes.enroll.done"),
    invalidate: [queryKeys.hub.fleet.all],
  });
  return (
    <NodesScaffold section="enroll">
      <ResourceView resource={hub}>
        {(s) => {
          const hubOn = isLocalHub(s);
          const enrolled = isEnrolledElsewhere(s);
          return (
            <div className="flex flex-col gap-5">
              {hubOn ? (
                <Card as="section">
                  <CardHeader title={t("nodes.enroll.hubOn")} />
                  <CardBody>
                    <Fields
                      items={[
                        [t("nodes.hub.nodeId"), s.nodeId || "—", { mono: true }],
                        [t("nodes.hub.endpoint"), s.hubEndpoint || "—", { mono: true }],
                        [t("nodes.hub.caFingerprint"), <FingerprintText key="fp" value={s.caFingerprint} />],
                      ]}
                    />
                    <p className="mt-3 text-sm text-fg-secondary">{t("nodes.enroll.hubOnHint")}</p>
                  </CardBody>
                </Card>
              ) : null}

              {enrolled ? (
                <Card as="section">
                  <CardHeader title={t("nodes.enroll.already")} />
                  <CardBody>
                    <Fields
                      items={[
                        [t("nodes.hub.nodeId"), s.nodeId, { mono: true }],
                        [t("nodes.hub.endpoint"), s.hubEndpoint, { mono: true }],
                        [t("nodes.hub.caFingerprint"), <FingerprintText key="fp" value={s.caFingerprint} />],
                      ]}
                    />
                    <p className="mt-3 text-sm text-fg-secondary">{t("nodes.enroll.alreadyHint")}</p>
                  </CardBody>
                </Card>
              ) : null}

              {!hubOn && !enrolled ? (
                <Card as="section">
                  <CardHeader title={t("nodes.enroll.title")} />
                  <CardBody className="flex flex-col gap-3">
                    <p className="text-sm text-fg-secondary">{t("nodes.enroll.desc")}</p>
                    <TextField label={t("nodes.enroll.hubEndpoint")} mono value={endpoint} onChange={(e) => setEndpoint(e.target.value)} description={t("nodes.enroll.hubEndpointHint")} />
                    <TextField label={t("nodes.enroll.caFingerprint")} mono value={caFp} onChange={(e) => setCaFp(e.target.value)} description={t("nodes.enroll.caFingerprintHint")} />
                    <TextField label={t("nodes.enroll.token")} mono value={token} onChange={(e) => setToken(e.target.value)} description={t("nodes.enroll.tokenHint")} />
                    <TextField label={t("nodes.enroll.name")} value={name} onChange={(e) => setName(e.target.value)} />
                    <Disclosure summary={t("nodes.edit.labels")} hint={labels ? t("common.filter.active", { n: labels.split(/[\n,]/).filter((l) => l.includes("=")).length || 1 }) : t("nodes.edit.labelsHint")} defaultOpen={Boolean(labels)}>
                      <TextField label={t("nodes.edit.labels")} value={labels} onChange={(e) => setLabels(e.target.value)} description={t("nodes.edit.labelsHint")} />
                    </Disclosure>
                    <ActionButton
                      op="node.enroll"
                      variant="primary"
                      blocked={!endpoint.trim() || !caFp.trim() || !token.trim() || !name.trim() ? t("nodes.enroll.incomplete") : undefined}
                      onRun={() => void enrollNode.run()}
                    >
                      {t("nodes.enroll.submit")}
                    </ActionButton>
                  </CardBody>
                </Card>
              ) : null}
            </div>
          );
        }}
      </ResourceView>
    </NodesScaffold>
  );
}
