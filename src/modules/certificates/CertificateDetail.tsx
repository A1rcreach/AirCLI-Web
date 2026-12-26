import { useCallback, useState } from "react";
import { Copy, Trash2 } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";

import { InspectorContent } from "../../layout/InspectorContent";
import { Fields } from "../../components/composite/Fields";
import { ResourceView } from "../../domain-ui/composite/ResourceView";
import { ActionButton } from "../../domain-ui/composite/ActionButton";
import { useListDetail } from "../../components/composite/list-detail";
import { Button } from "../../components/base/Button";
import { Disclosure } from "../../components/base/Disclosure";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { useHostQuery, queryKeys, queryMatchers, useActionMutation } from "../../api";
import { useSources } from "../../ports";
import { unixSeconds } from "../../primitive/time";
import { useNow } from "../../runtime/time";
import { AppLink, useCurrentHostId, useNavigation } from "../../navigation";
import { ExpiryBadge } from "./labels";
import { certKindLabel, chainLength, type CertSearch } from "./model";

/** /certificates/$name：证书详情（cert.show），进详情面板。删除是高危写（cert.delete，确认档由后端给）。 */
export function CertificateDetail({ name, search }: { name: string; search: CertSearch }) {
  const { t, format } = useI18n();
  const source = useSources().certs;
  useListDetail(name);
  const now = useNow();

  const { navigate } = useNavigation();
  const hostId = useCurrentHostId();
  const cert = useHostQuery((n) => queryKeys.host.certs.detail(n, name), (signal) => source.show(name, signal));
  const [copied, setCopied] = useState(false);
  const close = useCallback(() => void navigate({ to: "/hosts/$hostId/certificates", params: { hostId }, search: { ...search } }), [hostId, navigate, search]);
  const removeCert = useActionMutation({
    mutationFn: () => source.remove(name),
    success: () => t("cert.deleted", { name }),
    invalidate: [queryMatchers.hostCerts],
    onSuccess: () => close(),
  });  const remove = async () => {
    await removeCert.run();
  };
  return (
    <InspectorContent title={name} onClose={close}>
      <ResourceView resource={cert}>
        {(c) => (
          <div className="flex flex-col gap-5">
            <header className="flex flex-col gap-2">
              <p className="font-mono text-base font-medium text-fg">{c.name}</p>
              <div className="flex flex-wrap items-center gap-2">
                <ExpiryBadge notAfter={c.notAfter} now={now} />
                <span className="text-xs text-fg-tertiary">{t(c.source === "acme" ? "cert.source.acme" : "cert.source.import")}</span>
              </div>
            </header>
            <Fields
              items={[
                [t("cert.col.domains"), <ul key="d" className="flex flex-col gap-0.5 font-mono text-xs">{c.domains.map((d) => <li key={d}>{d}</li>)}</ul>],
                [t("cert.col.kind"), certKindLabel(c.kind, t("cert.kind.unknown")), { mono: true }],
                [t("cert.col.issuer"), c.issuer],
                [t("cert.notBefore"), format.dateTime(unixSeconds(c.notBefore)), { mono: true }],
                [t("cert.col.notAfter"), format.dateTime(unixSeconds(c.notAfter)) + " · " + format.relative(unixSeconds(c.notAfter), now), { mono: true }],
                [t("cert.fingerprint"), c.fingerprint.replace(/(..)(?=.)/g, "$1:"), { mono: true }],
                [t("cert.chain"), t("cert.chainCount", { n: chainLength(c.chain) })],
              ]}
            />
            {c.chain ? (
              <Disclosure summary={t("cert.pem")} framed>
                <div className="flex flex-col gap-2 px-4 pb-4">
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Copy aria-hidden className="size-3.5" />}
                      onClick={() => void navigator.clipboard?.writeText(c.chain ?? "").then(() => setCopied(true))}
                    >
                      {copied ? t("common.copied") : t("common.copy")}
                    </Button>
                  </div>
                  <pre className="max-h-56 overflow-auto rounded-md bg-inset p-3 font-mono text-2xs leading-4 text-fg-secondary">{c.chain}</pre>
                </div>
              </Disclosure>
            ) : null}
            <AppLink to="/governance/audit" search={{ target: "cert:" + c.name }} className="text-sm text-accent-fg hover:underline">
              {t("cert.auditLink")}
            </AppLink>
            <Card as="section" className="border-state-danger/25 bg-(image:--danger-zone-bg)">
              <CardHeader title={<span className="text-state-danger">{t("cert.delete")}</span>} description={t("cert.deleteQuestion", { name })} />
              <CardBody>
                <ActionButton op="cert.delete" subject={name} variant="danger" icon={<Trash2 aria-hidden className="size-3.5" />} question={t("cert.deleteQuestion", { name })} onRun={() => void remove()}>
                  {t("cert.delete")}
                </ActionButton>
              </CardBody>
            </Card>
          </div>
        )}
      </ResourceView>
    </InspectorContent>
  );
}
