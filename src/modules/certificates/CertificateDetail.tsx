import { useCallback, useEffect, useState } from "react";
import { Copy, Trash2 } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { formatDateTime, formatRelative } from "../../i18n/format";
import { InspectorContent } from "../../layout/InspectorContent";
import { Fields } from "../../components/composite/Fields";
import { ResourceView } from "../../components/composite/ResourceView";
import { ActionButton } from "../../components/composite/ActionButton";
import { useRunAction } from "../../components/composite/run-action";
import { Button } from "../../components/base/Button";
import { useResource } from "../../primitive/async";
import { useNow } from "../../primitive/time";
import { AppLink, useNavigation } from "../../routing";
import { useCertSource } from "./cert-source-context";
import { useCertsPage } from "./certs-context";
import { ExpiryBadge } from "./labels";
import { chainLength, type CertSearch } from "./model";

/** /certificates/$name：证书详情（cert.show），进详情面板。删除是高危写（cert.delete，确认档由后端给）。 */
export function CertificateDetail({ name, search }: { name: string; search: CertSearch }) {
  const { t, locale } = useI18n();
  const source = useCertSource();
  const page = useCertsPage();
  const now = useNow();
  const run = useRunAction();
  const { navigate } = useNavigation();
  const cert = useResource((signal) => source.show(name, signal), [source, name]);
  const [copied, setCopied] = useState(false);
  const { setSelected } = page;
  useEffect(() => {
    setSelected(name);
    return () => setSelected(null);
  }, [name, setSelected]);
  const close = useCallback(() => void navigate({ to: "/certificates", search: { ...search } }), [navigate, search]);
  const remove = async () => {
    if (await run(() => source.remove(name), t("cert.deleted", { name }))) {
      page.reload();
      close();
    }
  };
  return (
    <InspectorContent title={name} onClose={close}>
      <ResourceView resource={cert}>
        {(c) => (
          <>
            <header className="flex flex-col gap-2">
              <p className="font-mono text-base text-fg">{c.name}</p>
              <div className="flex flex-wrap items-center gap-2">
                <ExpiryBadge notAfter={c.notAfter} now={now} />
                <span className="text-xs text-fg-tertiary">{t(c.source === "acme" ? "cert.source.acme" : "cert.source.import")}</span>
              </div>
            </header>
            <Fields
              items={[
                [t("cert.col.domains"), <ul key="d" className="flex flex-col gap-0.5 font-mono text-xs">{c.domains.map((d) => <li key={d}>{d}</li>)}</ul>],
                [t("cert.col.issuer"), c.issuer],
                [t("cert.notBefore"), formatDateTime(locale, c.notBefore), { mono: true }],
                [t("cert.col.notAfter"), formatDateTime(locale, c.notAfter) + " · " + formatRelative(locale, c.notAfter, now), { mono: true }],
                [t("cert.fingerprint"), c.fingerprint.replace(/(..)(?=.)/g, "$1:"), { mono: true }],
                [t("cert.chain"), t("cert.chainCount", { n: chainLength(c.chain) })],
              ]}
            />
            {c.chain ? (
              <section className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <p className="type-overline">{t("cert.pem")}</p>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Copy aria-hidden className="size-3.5" />}
                    onClick={() => void navigator.clipboard?.writeText(c.chain ?? "").then(() => setCopied(true))}
                  >
                    {copied ? t("common.copied") : t("common.copy")}
                  </Button>
                </div>
                <pre className="max-h-56 overflow-auto rounded-md bg-inset p-3 font-mono text-[11px] leading-4 text-fg-secondary">{c.chain}</pre>
              </section>
            ) : null}
            <AppLink to="/audit" search={{ q: name }} className="text-sm text-accent-fg hover:underline">
              {t("cert.auditLink")}
            </AppLink>
            <div className="border-t border-line-subtle pt-4">
              <ActionButton op="cert.delete" variant="danger" icon={<Trash2 aria-hidden className="size-3.5" />} question={t("cert.deleteQuestion", { name })} onRun={() => void remove()}>
                {t("cert.delete")}
              </ActionButton>
            </div>
          </>
        )}
      </ResourceView>
    </InspectorContent>
  );
}
