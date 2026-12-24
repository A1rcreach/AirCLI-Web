import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { TextField } from "../../components/base/TextField";
import { Select } from "../../components/base/Select";
import { Button } from "../../components/base/Button";
import { ActionButton } from "../../components/composite/ActionButton";
import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import { useHostQuery, useActionMutation, queryKeys, queryMatchers } from "../../api";
import { useSources } from "../../app/sources-context";
import { draftIssue, draftOf, parseHosts, siteOf, type DraftIssue, type SiteDraft } from "./model";
import type { GatewaySite } from "./source";
import { useCertsSource } from "../certificates/public";

const NO_CERT = "__none__";
const ISSUE_KEY: Record<DraftIssue, MessageKey> = {
  name: "sites.issue.name",
  hosts: "sites.issue.hosts",
  host: "sites.issue.host",
  routes: "sites.issue.routes",
  path: "sites.issue.path",
  pathTwice: "sites.issue.pathTwice",
  upstream: "sites.issue.upstream",
};

/** 新建（site 为空）或整体替换一个站点。站点只写 ctl.db，要“应用到网关”才生效；父组件挂载它就是打开。 */
export function SiteDialog({ site, onClose, onDone }: { site?: GatewaySite; onClose: () => void; onDone: (name: string) => void }) {
  const { t } = useI18n();
  const { gateway: source } = useSources();
  const certSource = useCertsSource();
  const saveSite = useActionMutation({
    mutationFn: () => source.setSite(siteOf(draft)),
    success: () => t("sites.saved", { name: draft.name }),
    invalidate: [queryMatchers.hostSites],
    onSuccess: () => onDone(draft.name),
  });
  const certs = useHostQuery((n) => queryKeys.host.certs.list(n), (signal) => certSource.list(signal));
  const [draft, setDraft] = useState<SiteDraft>(() => draftOf(site));
  const editing = site !== undefined;
  const issue = draftIssue(draft);
  const hosts = parseHosts(draft.hosts);
  const patchRoute = (i: number, patch: Partial<SiteDraft["routes"][number]>) => setDraft((d) => ({ ...d, routes: d.routes.map((r, j) => (j === i ? { ...r, ...patch } : r)) }));
  const known = certs.data ?? [];
  const names = new Set(known.map((c) => c.name));
  if (draft.cert) names.add(draft.cert);
  const issueText = issue ? t(ISSUE_KEY[issue.issue], { value: issue.value ?? "" }) : "";
  const submit = async () => {
    await saveSite.run();
  };
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent
        title={editing ? t("sites.dialog.edit", { name: draft.name }) : t("sites.dialog.new")}
        description={t("sites.dialog.desc")}
        footer={
          <>
            <Button variant="ghost" onClick={onClose}>
              {t("dialog.cancel")}
            </Button>
            {issue ? (
              <Button variant="primary" unavailableReason={issueText}>
                {t("sites.dialog.save")}
              </Button>
            ) : (
              <ActionButton op="gateway.site.set" variant="primary" onRun={() => void submit()}>
                {t("sites.dialog.save")}
              </ActionButton>
            )}
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <TextField
            label={t("sites.dialog.name")}
            mono
            value={draft.name}
            disabled={editing}
            onChange={(e) => setDraft({ ...draft, name: e.target.value.trim().toLowerCase() })}
            error={draft.name && issue?.issue === "name" ? t("sites.issue.name", { value: "" }) : undefined}
            description={t("sites.dialog.nameHint")}
          />
          <TextField
            label={t("sites.dialog.hosts")}
            mono
            value={draft.hosts}
            onChange={(e) => setDraft({ ...draft, hosts: e.target.value })}
            error={draft.hosts && issue?.issue === "host" ? t("sites.issue.host", { value: issue.value ?? "" }) : undefined}
            description={hosts.length ? hosts.join(" · ") : t("sites.dialog.hostsHint")}
          />
          <Select
            label={t("sites.dialog.cert")}
            value={draft.cert || NO_CERT}
            onValueChange={(v) => setDraft({ ...draft, cert: v === NO_CERT ? "" : v })}
            options={[{ value: NO_CERT, label: t("sites.noCert") }, ...[...names].sort().map((n) => ({ value: n, label: n }))]}
            description={t("sites.dialog.certHint")}
          />
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 text-sm font-medium text-fg">{t("sites.dialog.routes")}</legend>
            {draft.routes.map((r, i) => (
              <div key={i} className="grid grid-cols-[1fr_1.4fr_auto] items-start gap-2">
                <TextField label={t("sites.dialog.path") + " " + (i + 1)} mono value={r.path} onChange={(e) => patchRoute(i, { path: e.target.value.trim() })} error={(issue?.issue === "path" || issue?.issue === "pathTwice") && issue.value === r.path ? issueText : undefined} />
                <TextField label={t("sites.dialog.upstream") + " " + (i + 1)} mono value={r.upstream} onChange={(e) => patchRoute(i, { upstream: e.target.value })} description={i === 0 ? t("sites.dialog.upstreamHint") : undefined} />
                <div className="pt-6">
                  <Button variant="ghost" size="sm" icon={<Trash2 aria-hidden className="size-3.5" />} onClick={() => setDraft({ ...draft, routes: draft.routes.filter((_, j) => j !== i) })}>
                    <span className="sr-only">{t("sites.dialog.removeRoute") + " " + (i + 1)}</span>
                  </Button>
                </div>
              </div>
            ))}
            <div>
              <Button size="sm" icon={<Plus aria-hidden className="size-3.5" />} onClick={() => setDraft({ ...draft, routes: [...draft.routes, { path: "", upstream: "" }] })}>
                {t("sites.dialog.addRoute")}
              </Button>
            </div>
          </fieldset>
        </div>
      </DialogContent>
    </Dialog>
  );
}
