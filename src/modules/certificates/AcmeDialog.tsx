import { useState } from "react";
import { ArrowRight, KeyRound, Sparkles } from "lucide-react";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { TextField } from "../../components/base/TextField";
import { Button } from "../../components/base/Button";
import { Badge } from "../../components/base/Badge";
import { ActionButton } from "../../components/composite/ActionButton";
import { useI18n } from "../../i18n/i18n-context";
import { parseDomains } from "./model";
import { useSources } from "../../app/sources-context";
import { queryMatchers, useActionMutation } from "../../api";

const NAME = /^[a-z0-9][a-z0-9.-]{0,62}$/;

/** 由第一个域名推一个可用的证书名（通配符 *.x 记作 wildcard.x）；推不出合法名字时不给建议 */
function suggestName(domain: string | undefined): string | null {
  if (!domain) return null;
  const n = domain.toLowerCase().replace(/^\*\./, "wildcard.");
  return NAME.test(n) ? n : null;
}

/**
 * 向 ACME 目录申请证书：先写域名（想要什么），再定名字（站点按名字引用）；名字可一键取自主域名。
 * 顶部三步流向说明会发生什么，域名即时解析成胶囊预览；密钥由主机代理生成，网页只拿到公开记录。
 */
export function AcmeDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (open: boolean) => void; onDone: (name: string) => void }) {
  const { t } = useI18n();
  const source = useSources().certs;

  const [name, setName] = useState("");
  const [domains, setDomains] = useState("");
  const list = parseDomains(domains);
  const orderCert = useActionMutation({
    mutationFn: () => source.acme(name, list),
    success: () => t("cert.acme.done", { name }),
    invalidate: [queryMatchers.hostCerts],
    onSuccess: () => onDone(name),
  });
  const suggestion = suggestName(list[0]);
  const nameError = name && !NAME.test(name) ? t("cert.acme.nameRule") : undefined;
  const ready = NAME.test(name) && list.length > 0;
  const submit = async () => {
    if (await orderCert.run()) {
      setName("");
      setDomains("");
    }
  };
  const steps = [t("cert.acme.flow.fill"), t("cert.acme.flow.order"), t("cert.acme.flow.listed")];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={t("cert.acme.title")}
        description={t("cert.acme.desc")}
        footer={
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              {t("dialog.cancel")}
            </Button>
            {ready ? (
              <ActionButton op="cert.acme" variant="primary" onRun={() => void submit()}>
                {t("cert.acme.submit")}
              </ActionButton>
            ) : (
              <Button variant="primary" unavailableReason={t("cert.acme.incomplete")}>
                {t("cert.acme.submit")}
              </Button>
            )}
          </>
        }
      >
        <div className="flex flex-col gap-5">
          <ol aria-label={t("cert.acme.flow")} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 rounded-lg border border-line-subtle bg-inset px-3 py-2.5 text-2xs text-fg-tertiary">
            {steps.map((s, i) => (
              <li key={s} className="contents">
                {i > 0 ? <ArrowRight aria-hidden className="size-3 shrink-0" /> : null}
                <span className="flex min-w-0 items-center gap-1.5">
                  <span aria-hidden className={i === 0 ? "grid size-4 shrink-0 place-items-center rounded-full bg-accent font-mono text-2xs text-fg-on-accent" : "grid size-4 shrink-0 place-items-center rounded-full border border-line font-mono text-2xs"}>
                    {i + 1}
                  </span>
                  <span className={i === 0 ? "text-fg-secondary" : undefined}>{s}</span>
                </span>
              </li>
            ))}
          </ol>
          <div className="flex flex-col gap-2">
            <TextField label={t("cert.acme.domains")} mono inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={domains} onChange={(e) => setDomains(e.target.value)} description={list.length ? undefined : t("cert.acme.domainsHint")} />
            {list.length ? (
              <div aria-label={t("cert.acme.domainsCount", { n: list.length })} className="flex flex-wrap items-center gap-1.5">
                {list.map((d, i) => (
                  <Badge key={d} mono tone={i === 0 ? "accent" : "neutral"}>
                    {d}
                  </Badge>
                ))}
                <span className="text-2xs text-fg-tertiary">{t("cert.acme.domainsCount", { n: list.length })} · {t("cert.acme.primary")}</span>
              </div>
            ) : null}
          </div>
          <div className="flex flex-col gap-2">
            <TextField label={t("cert.acme.name")} mono autoCapitalize="none" autoCorrect="off" spellCheck={false} value={name} onChange={(e) => setName(e.target.value.trim().toLowerCase())} error={nameError} description={t("cert.acme.nameHint")} />
            {suggestion && suggestion !== name ? (
              <button type="button" onClick={() => setName(suggestion)} className="inline-flex min-h-9 items-center gap-1.5 self-start rounded-full border border-accent/40 bg-accent-soft px-3 text-xs text-accent-fg transition-colors duration-fast hover:border-accent">
                <Sparkles aria-hidden className="size-3.5" />
                {t("cert.acme.useName", { name: suggestion })}
              </button>
            ) : null}
          </div>
          <p className="flex items-start gap-2 text-xs text-fg-tertiary">
            <KeyRound aria-hidden className="mt-0.5 size-3.5 shrink-0 text-accent-fg" />
            {t("cert.acme.keyNote")}
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
