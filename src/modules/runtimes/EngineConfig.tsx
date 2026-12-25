import { useState } from "react";
import { ArrowRight, FileCog, RotateCcw, ScanEye, TriangleAlert } from "lucide-react";
import { showBackendText } from "../../i18n/backend-text";
import { useI18n } from "../../i18n/i18n-context";
import { describeCause, useAvailability } from "../../access";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Skeleton } from "../../primitive/loading";
import { ActionButton } from "../../components/composite/ActionButton";
import { HostCapabilityNotice } from "../../components/composite/HostCapabilityNotice";
import { InlineError } from "../../components/composite/InlineError";
import { ResourceView } from "../../components/composite/ResourceView";
import { useHostQuery, queryMatchers, useActionMutation, queryKeys } from "../../api";
import { useSources } from "../../app/sources-context";
import { useTargetHostCapability } from "../../app/host-capability";
import { extensionOf, type ExtArgs, type ExtParam } from "../../components/composite/runtime-ext";
import { ExtFields } from "../../components/composite/runtime-ext";
import { useExtForm } from "../../components/composite/runtime-ext";
import { unsupportedReason } from "./model";
import type { EnginePreview, EngineShow, RuntimeStatus } from "./source";
import { BREAKPOINTS, useViewportWidth } from "../../primitive/viewport";
import { Disclosure } from "../../components/base/Disclosure";

const SET = extensionOf("docker", "engine.set");
const PARAMS: readonly ExtParam[] = SET?.params ?? [];

/**
 * Docker 引擎配置（面板 docker.engine，管理员）：daemon.json 的白名单部分，字段来自契约 engine.set 的参数。
 * 语义是“白名单部分整体替换”：留空 = 引擎默认（键从文件里去掉），白名单外的键原样保留（列在下面）。
 * 改完先“预演”（engine.preview，不改任何东西）看逐项改动与后端的重启警告；应用（engine.set）要按住确认，
 * 而且只能应用刚预演过的那一份——表单再改就要重新预演。
 */
export function EngineConfig({ status }: { status: RuntimeStatus }) {
  const { t, text } = useI18n();
  const narrow = useViewportWidth() < BREAKPOINTS.narrow;
  const offWhy = unsupportedReason(status, "engine.show");
  const off = offWhy ? text(offWhy) : undefined;
  return (
    <section aria-label={t("panel.docker.engine")} className="relative overflow-hidden rounded-xl border border-line-subtle bg-surface">
      <header className="flex flex-wrap items-center gap-3 border-b border-line-subtle px-4 py-3.5 narrow:px-5 narrow:py-4">
        <span className="grid size-8 place-items-center rounded-md bg-accent-soft text-accent-fg">
          <FileCog aria-hidden className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-md font-medium text-fg">{t("panel.docker.engine")}</h2>
          <p className="text-xs text-fg-tertiary">{t("runtimes.engine.desc")}</p>
        </div>
      </header>
      {off ? (
        <p className="px-4 py-5 text-sm text-fg-tertiary narrow:px-5 narrow:py-6">{off}</p>
      ) : narrow ? (
        /* 手机：引擎配置是低频的管理员操作，长表单默认收起，摘要行一点即开 */
        <div className="px-4 py-3">
          <Disclosure summary={t("runtimes.engine.expand")}>
            <div className="-mx-4 -mb-3 border-t border-line-subtle">
              <EngineLoader status={status} />
            </div>
          </Disclosure>
        </div>
      ) : (
        <EngineLoader status={status} />
      )}
    </section>
  );
}

/** 读现在的配置（engine.show）再画表单；引擎不提供时（Podman）上面直接写原因，不读 */
function EngineLoader({ status }: { status: RuntimeStatus }) {
  const { runtimes: source } = useSources();
  const hostCap = useTargetHostCapability("docker");
  const engine = useHostQuery((n) => queryKeys.host.runtimes.engine(n), (signal) => source.engine(signal), { enabled: !hostCap.blocked });
  if (hostCap.blocked) {
    return (
      <div className="p-5">
        <HostCapabilityNotice message={hostCap.reason} tone="blocked" />
      </div>
    );
  }
  return (
    <ResourceView resource={engine} skeleton={<Skeleton className="m-5 h-48" />}>
      {(e) => <EngineForm key={JSON.stringify(e.config)} engine={e} status={status} />}
    </ResourceView>
  );
}

function EngineForm({ engine, status }: { engine: EngineShow; status: RuntimeStatus }) {
  const i18n = useI18n();
  const { t, tOr, text } = i18n;
  const { runtimes: source } = useSources();
  const hostCap = useTargetHostCapability("docker");
  const form = useExtForm(PARAMS, { ...engine.config });
  const [preview, setPreview] = useState<{ args: string; result: EnginePreview } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const previewAccess = useAvailability("runtime.ext.docker.engine.preview");
  const key = JSON.stringify(form.args);
  const current = preview && preview.args === key ? preview.result : null;
  const blockedSet = showBackendText(unsupportedReason(status, "engine.set"), text) || undefined;
  const blockedPreview = hostCap.reason ?? (showBackendText(unsupportedReason(status, "engine.preview"), text) || (form.problem ? t("services.ext.param.fix") : undefined));
  const previewReason = blockedPreview ?? (previewAccess.state === "unavailable" ? describeCause(previewAccess.cause, i18n) : undefined);
  const runPreview = async (args: ExtArgs) => {
    setBusy(true);
    setError(null);
    try {
      setPreview({ args: JSON.stringify(args), result: await source.previewEngine(args) });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  const applyEngine = useActionMutation({
    mutationFn: () => source.ext("runtime.ext.docker.engine.set", form.args),
    success: () => t("runtimes.engine.applied"),
    errorToast: false,
    invalidate: [queryMatchers.hostRuntimes],
    onSuccess: () => setPreview(null),
    onError: (err) => setError(err.cause),
  });
  const apply = async () => {
    setError(null);
    applyEngine.reset();
    await applyEngine.run();
  };
  const applyBlocked = hostCap.reason ?? blockedSet ?? (!current ? t("runtimes.engine.previewFirst") : current.changes.length === 0 ? t("runtimes.engine.noChange") : undefined);
  return (
    <div className="grid grid-cols-1 wide:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      <div className="flex flex-col gap-5 p-4 narrow:p-5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-fg-tertiary">
          <span className="break-all font-mono text-fg-secondary">{engine.path}</span>
          {engine.exists ? null : <Badge tone="info">{t("runtimes.engine.newFile")}</Badge>}
        </div>
        <div className="grid grid-cols-1 gap-x-5 gap-y-4 compact:grid-cols-2">
          <ExtFields params={PARAMS} form={form} labelBase="runtimes.ext.param.docker.engine.set" />
        </div>
        {engine.other.length ? (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-fg-tertiary">{t("runtimes.engine.other")}</span>
            {engine.other.map((k) => (
              <span key={k} className="rounded-xs border border-line-subtle bg-inset px-1.5 py-0.5 font-mono text-2xs text-fg-secondary">
                {k}
              </span>
            ))}
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <Button icon={<ScanEye aria-hidden className="size-3.5" />} variant="primary" loading={busy} unavailableReason={previewReason} onClick={() => void runPreview(form.args)}>
            {t("runtimes.engine.preview")}
          </Button>
          <Button variant="ghost" icon={<RotateCcw aria-hidden className="size-3.5" />} onClick={() => (form.reset({ ...engine.config }), setPreview(null))}>
            {t("runtimes.engine.reset")}
          </Button>
        </div>
        {error ? <InlineError error={error} /> : null}
      </div>
      <aside aria-label={t("runtimes.engine.changes")} className="flex flex-col gap-3 border-t border-line-subtle bg-inset/50 p-4 narrow:p-5 wide:border-l wide:border-t-0">
        <h3 className="type-overline">{t("runtimes.engine.changes")}</h3>
        {!current ? (
          <p className="text-sm text-fg-tertiary">{preview ? t("runtimes.engine.stale") : t("runtimes.engine.idle")}</p>
        ) : current.changes.length === 0 ? (
          <p className="text-sm text-fg-tertiary">{t("runtimes.engine.noChange")}</p>
        ) : (
          <>
            <ul className="flex flex-col gap-2">
              {current.changes.map((c) => (
                <li key={c.field} className="rounded-md border border-line-subtle bg-surface px-3 py-2">
                  <p className="text-xs font-medium text-fg">{tOr("runtimes.ext.param.docker.engine.set." + c.field, c.field)}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-2xs">
                    <span className="rounded-xs bg-state-danger-soft px-1.5 py-0.5 text-state-danger line-through decoration-state-danger/60">{c.from || t("runtimes.engine.default")}</span>
                    <ArrowRight aria-hidden className="size-3 text-fg-tertiary" />
                    <span className="rounded-xs bg-state-success-soft px-1.5 py-0.5 text-state-success">{c.to || t("runtimes.engine.default")}</span>
                  </p>
                </li>
              ))}
            </ul>
            {current.warning ? (
              <p role="alert" className="flex items-start gap-2 rounded-md border border-state-warning/40 bg-state-warning-soft px-3 py-2 text-sm text-state-warning">
                <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                {i18n.text(current.warning)}
              </p>
            ) : null}
            {current.restart ? <Badge tone="warning" dot>{t("runtimes.engine.restart")}</Badge> : null}
          </>
        )}
        <div className="mt-auto grid pt-2 narrow:block">
          <ActionButton op="runtime.ext.docker.engine.set" subject="daemon.json" variant="danger" blocked={applyBlocked} onRun={() => void apply()}>
            {t("runtimes.engine.apply")}
          </ActionButton>
        </div>
      </aside>
    </div>
  );
}
