import { useContext, useState } from "react";
import { ShieldOff } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { InspectorContent } from "../../layout/InspectorContent";
import { useDomainQuery } from "../../api";
import { useSources } from "../../app/sources-context";
import { useNow } from "../../primitive/time";
import { useNavigation } from "../../routing";
import { ListDetailContext } from "../../components/composite/list-detail";
import { ResourceView } from "../../components/composite/ResourceView";
import { Fields } from "../../components/composite/Fields";
import { FingerprintText } from "../../components/composite/FingerprintText";
import { DetailSection, DangerZone } from "../../components/composite/DetailSection";
import { ActionButton } from "../../components/composite/ActionButton";
import { useRunAction } from "../../components/composite/run-action";
import { TextField } from "../../components/base/TextField";
import { Time } from "../../components/composite/Time";

/** 远程 CLI 证书详情。 */
export function CredentialDetail({ id }: { kind: string; id: string }) {
  const { t } = useI18n();
  const source = useSources().identity;
  const { navigate } = useNavigation();
  const now = useNow();
  const list = useContext(ListDetailContext);
  const run = useRunAction();
  const [reason, setReason] = useState("");
  const certs = useDomainQuery(["identity", "remoteCerts"], (signal) => source.remoteCerts(signal));

  const close = () => void navigate({ to: "/identity/credentials" });

  return (
    <InspectorContent title={id} onClose={close}>
      <ResourceView resource={certs}>
        {(rows) => {
          const cert = rows.find((r) => r.name === id);
          if (!cert) return <p className="text-sm text-fg-tertiary">{t("identity.remote.empty")}</p>;
          return (
            <div className="flex flex-col gap-5">
              <DetailSection title={t("identity.credentials.remote")}>
                <Fields
                  items={[
                    [t("identity.remote.name"), cert.name, { mono: true }],
                    [t("identity.remote.generation"), String(cert.generation), { mono: true }],
                    [t("identity.remote.serial"), cert.serial, { mono: true }],
                    [t("cert.col.notAfter"), <Time key="exp" ts={cert.notAfter * 1000} now={now} />],
                    [t("cert.fingerprint"), <FingerprintText key="fp" value={cert.fingerprint} />],
                  ]}
                />
              </DetailSection>
              {!cert.revokedAt ? (
                <DangerZone title={t("identity.remote.revoke")}>
                  <div className="flex flex-col gap-3">
                    <TextField
                      label={t("cert.revoke.reason")}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder={t("identity.remote.dangerHint")}
                    />
                    <ActionButton
                      op="cert.remote_cli.revoke"
                      resource={cert.name}
                      variant="danger"
                      icon={<ShieldOff aria-hidden className="size-3.5" />}
                      blocked={!reason.trim() ? t("cert.revoke.reasonEmpty") : undefined}
                      question={t("identity.remote.revokeQuestion", { name: cert.name })}
                      onRun={() =>
                        void run(() => source.revokeRemote(cert.name, reason.trim()), t("identity.remote.revokedDone", { name: cert.name })).then((ok) => {
                          if (ok) {
                            list?.reload();
                            certs.reload();
                          }
                        })
                      }
                    >
                      {t("identity.remote.revoke")}
                    </ActionButton>
                  </div>
                </DangerZone>
              ) : null}
            </div>
          );
        }}
      </ResourceView>
    </InspectorContent>
  );
}
