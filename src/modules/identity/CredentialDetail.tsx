import { useState} from "react";
import { ShieldOff } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { InspectorContent } from "../../layout/InspectorContent";
import { useDomainQuery, useActionMutation, queryKeys } from "../../api";
import { useSources } from "../../ports";
import { unixSeconds } from "../../primitive/time";
import { useNow } from "../../runtime/time";
import { useNavigation } from "../../navigation";
import { EmptyState } from "../../components/composite/EmptyState";
import { ResourceView } from "../../domain-ui/composite/ResourceView";
import { Fields } from "../../components/composite/Fields";
import { FingerprintText } from "../../domain-ui/composite/FingerprintText";
import { DetailSection, DangerZone } from "../../components/composite/DetailSection";
import { ActionButton } from "../../domain-ui/composite/ActionButton";
import { TextField } from "../../components/base/TextField";
import { Time } from "../../domain-ui/composite/Time";

/** 远程 CLI 证书详情。 */
export function CredentialDetail({ id }: { kind: string; id: string }) {
  const { t } = useI18n();
  const source = useSources().identity;
  const { navigate } = useNavigation();
  const now = useNow();
  const [reason, setReason] = useState("");
  const revokeRemote = useActionMutation({
    mutationFn: () => source.revokeRemote(id, reason.trim()),
    success: () => t("identity.remote.revokedDone", { name: id }),
    invalidate: [queryKeys.hub.identity.remoteCerts],
  });
  const certs = useDomainQuery(queryKeys.hub.identity.remoteCerts, (signal) => source.remoteCerts(signal));

  const close = () => void navigate({ to: "/governance/identity/credentials" });

  return (
    <InspectorContent title={id} onClose={close}>
      <ResourceView resource={certs}>
        {(state) => {
          if (!state.configured) {
            return <EmptyState size="sm" icon={<ShieldOff aria-hidden className="size-5" />} title={t("cert.linkCa.unconfiguredTitle")} description={t("cert.linkCa.unconfiguredDesc")} />;
          }
          const cert = state.certs.find((r) => r.name === id);
          if (!cert) return <p className="text-sm text-fg-tertiary">{t("identity.remote.empty")}</p>;
          return (
            <div className="flex flex-col gap-5">
              <DetailSection title={t("identity.credentials.remote")}>
                <Fields
                  items={[
                    [t("identity.remote.name"), cert.name, { mono: true }],
                    [t("identity.remote.generation"), String(cert.generation), { mono: true }],
                    [t("identity.remote.serial"), cert.serial, { mono: true }],
                    [t("cert.col.notAfter"), <Time key="exp" ts={unixSeconds(cert.notAfter)} now={now} />],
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
                        void revokeRemote.run()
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
