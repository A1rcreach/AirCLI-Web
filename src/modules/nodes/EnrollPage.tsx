import { useState } from "react";
import { useI18n } from "../../i18n/i18n-context";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { TextField } from "../../components/base/TextField";
import { ActionButton } from "../../components/composite/ActionButton";
import { Fields } from "../../components/composite/Fields";
import { ResourceView } from "../../components/composite/ResourceView";
import { useRunAction } from "../../components/composite/run-action";
import { useResource } from "../../primitive/async";
import { NodesScaffold } from "./NodesScaffold";
import { useNodesSource } from "./nodes-source-context";

/** /nodes/enroll：本机加入 Hub（ca_fingerprint 必填）。 */
export function EnrollPage() {
  const { t } = useI18n();
  const source = useNodesSource();
  const run = useRunAction();
  const hub = useResource((signal) => source.hubStatus(signal), [source]);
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
    hub.reload();
  };

  return (
    <NodesScaffold section="enroll">
      <ResourceView resource={hub}>
        {(s) => (
          <div className="flex flex-col gap-5">
            {s.nodeId && s.hubEndpoint ? (
              <Card as="section">
                <CardHeader title={t("nodes.enroll.already")} />
                <CardBody>
                  <Fields
                    items={[
                      [t("nodes.hub.nodeId"), s.nodeId, { mono: true }],
                      [t("nodes.hub.endpoint"), s.hubEndpoint, { mono: true }],
                      [t("nodes.hub.caFingerprint"), s.caFingerprint || "—", { mono: true }],
                    ]}
                  />
                  <p className="mt-3 text-sm text-fg-secondary">{t("nodes.enroll.alreadyHint")}</p>
                </CardBody>
              </Card>
            ) : null}
            <Card as="section">
              <CardHeader title={t("nodes.enroll.title")} />
              <CardBody className="flex flex-col gap-3">
                <p className="text-sm text-fg-secondary">{t("nodes.enroll.desc")}</p>
                <TextField label={t("nodes.enroll.hubEndpoint")} mono value={endpoint} onChange={(e) => setEndpoint(e.target.value)} description={t("nodes.enroll.hubEndpointHint")} />
                <TextField label={t("nodes.enroll.caFingerprint")} mono value={caFp} onChange={(e) => setCaFp(e.target.value)} description={t("nodes.enroll.caFingerprintHint")} />
                <TextField label={t("nodes.enroll.token")} mono value={token} onChange={(e) => setToken(e.target.value)} description={t("nodes.enroll.tokenHint")} />
                <TextField label={t("nodes.enroll.name")} value={name} onChange={(e) => setName(e.target.value)} />
                <TextField label={t("nodes.edit.labels")} value={labels} onChange={(e) => setLabels(e.target.value)} description={t("nodes.edit.labelsHint")} />
                <ActionButton
                  op="node.enroll"
                  variant="primary"
                  blocked={!endpoint.trim() || !caFp.trim() || !token.trim() || !name.trim() ? t("nodes.enroll.incomplete") : undefined}
                  onRun={() => void run(enroll, t("nodes.enroll.done"))}
                >
                  {t("nodes.enroll.submit")}
                </ActionButton>
              </CardBody>
            </Card>
          </div>
        )}
      </ResourceView>
    </NodesScaffold>
  );
}
