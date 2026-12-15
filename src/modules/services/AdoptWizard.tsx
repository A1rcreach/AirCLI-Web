import { useContext, useState, type ReactNode } from "react";
import { clsx } from "clsx";
import { ArrowDownToLine, ArrowLeft, ArrowRight, Check, Eye, Lock, Terminal } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import { Button } from "../../components/base/Button";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { Skeleton } from "../../components/base/Skeleton";
import { ActionButton } from "../../components/composite/ActionButton";
import { ErrorCallout } from "../../components/composite/ErrorCallout";
import { Fields } from "../../components/composite/Fields";
import { HashText } from "../../components/composite/HashText";
import { ListDetailContext } from "../../components/composite/list-detail";
import { SearchInput } from "../../components/composite/SearchInput";
import { useRunAction } from "../../components/composite/run-action";
import { dataOf, useResource } from "../../primitive/async";
import { describeCause, useAvailability } from "../../access";
import { useNavigation } from "../../routing";
import { PhaseOrb } from "./labels";
import type { AdoptRequest, AdoptResult, Candidate, Service } from "./source";
import { ADOPT_STEPS, adoptable, adoptTargets, type AdoptSearch, type AdoptStep } from "./model";
import { useServicesSource } from "./services-source-context";

/**
 * 收养向导（对话框，头和底部按钮固定、中间滚动）：选 unit → 选目标服务 → 预览 → 确认。
 * 预览是 service.adopt 的 dry run，不改任何东西；只有用户在预览之后点确认，才带着预览摘要发正式请求。
 * 不会自动收养：预览和确认是两次明确的点击，预览之后对象有变化时后端拒绝（要重新预览）。
 */
export function AdoptWizard({ search }: { search: AdoptSearch }) {
  const { t } = useI18n();
  const { navigate } = useNavigation();
  const a = useAvailability("service.candidates");
  const close = () => void navigate({ to: "/services" });
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : close())}>
      {a.state === "available" ? (
        <WizardBody search={search} onClose={close} />
      ) : (
        <DialogContent title={t("services.adopt.title")} width="lg" footer={<Button onClick={close}>{t("common.close")}</Button>}>
          {a.state === "unavailable" ? describeCause(a.cause, t) : <Skeleton className="h-10 w-full" />}
        </DialogContent>
      )}
    </Dialog>
  );
}

function WizardBody({ search, onClose }: { search: AdoptSearch; onClose: () => void }) {
  const { t } = useI18n();
  const source = useServicesSource();
  const { navigate } = useNavigation();
  const run = useRunAction();
  const list = useContext(ListDetailContext);
  const candidates = useResource((signal) => source.candidates(signal), [source]);
  const units = dataOf(candidates)?.filter(adoptable);
  const services = useResource((signal) => source.list(signal), [source]);
  const [preview, setPreview] = useState<{ key: string; result: AdoptResult } | null>(null);
  const [previewError, setPreviewError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const step = search.step ?? "unit";
  const go = (patch: AdoptSearch, replace = false) => void navigate({ to: "/services/adopt", search: { ...search, ...patch }, replace });

  const candidate = (units ?? []).find((c) => c.ref.unit === search.ref && c.source === (search.source ?? "unit") && !c.blocked);
  const target = adoptTargets(dataOf(services) ?? []).find((s) => s.name === search.target);
  const request: AdoptRequest | null = candidate && target ? { source: candidate.source, ref: candidate.ref, name: target.name, kind: target.kind } : null;
  const key = request ? [request.source, request.ref.unit, request.name, request.kind].join("|") : "";
  const current = preview && preview.key === key ? preview.result : null;

  const runPreview = async () => {
    if (!request) return;
    setBusy(true);
    setPreviewError(null);
    try {
      const result = await source.previewAdopt(request);
      setPreview({ key, result });
      go({ step: "preview" });
    } catch (err) {
      setPreviewError(err);
    } finally {
      setBusy(false);
    }
  };
  const confirm = async () => {
    if (!request || !current) return;
    if (await run(() => source.adopt(request, current.preview), t("services.adopt.done", { unit: request.ref.unit, name: request.name }))) {
      list?.reload();
      void navigate({ to: "/services/$name", params: { name: request.name } });
    }
  };

  const back = step === "service" ? "unit" : step === "preview" ? "service" : null;
  const footer = (
    <div className="flex w-full items-center justify-between gap-2">
      <Button variant="ghost" onClick={onClose}>
        {t("common.cancel")}
      </Button>
      <div className="flex items-center gap-2">
        {back ? (
          <Button icon={<ArrowLeft aria-hidden className="size-3.5" />} onClick={() => go({ step: back })}>
            {t("services.adopt.back")}
          </Button>
        ) : null}
        {step === "unit" ? (
          <Button variant="primary" icon={<ArrowRight aria-hidden className="size-3.5" />} unavailableReason={candidate ? undefined : t("services.adopt.pickUnit")} onClick={() => go({ step: "service" })}>
            {t("services.adopt.next")}
          </Button>
        ) : step === "service" ? (
          <Button variant="primary" loading={busy} icon={<Eye aria-hidden className="size-3.5" />} unavailableReason={!candidate ? t("services.adopt.pickUnit") : !target ? t("services.adopt.pickService") : undefined} onClick={() => void runPreview()}>
            {t("services.adopt.preview")}
          </Button>
        ) : (
          <ActionButton
            op="service.adopt"
            resource={request?.name}
            variant="primary"
            icon={<ArrowDownToLine aria-hidden className="size-3.5" />}
            blocked={!request ? t("services.adopt.pickService") : !current ? t("services.adopt.previewFirst") : undefined}
            question={request ? t("services.adopt.question", { unit: request.ref.unit, name: request.name }) : undefined}
            onRun={() => void confirm()}
          >
            {t("services.adopt.confirm")}
          </ActionButton>
        )}
      </div>
    </div>
  );

  return (
    <DialogContent title={t("services.adopt.title")} description={t("services.adopt.desc")} width="lg" footer={footer}>
      <Stepper step={step} />
      <div className="mt-5">
        {step === "unit" ? (
          <UnitStep candidates={units} error={candidates.status === "error" ? candidates.error : null} retry={candidates.reload} search={search} onPick={(c) => go({ source: c.source, ref: c.ref.unit }, true)} />
        ) : step === "service" ? (
          <ServiceStep services={dataOf(services)} unit={candidate?.ref.unit ?? search.ref ?? ""} selected={search.target} onPick={(s) => go({ target: s.name }, true)} error={previewError} />
        ) : current && request ? (
          <PreviewStep request={request} result={current} />
        ) : (
          <div className="flex flex-col items-start gap-3">
            <p className="text-sm text-fg-secondary">{t("services.adopt.previewMissing")}</p>
            {previewError ? <ErrorCallout error={previewError} /> : null}
            <Button icon={<Eye aria-hidden className="size-3.5" />} loading={busy} unavailableReason={request ? undefined : t("services.adopt.pickService")} onClick={() => void runPreview()}>
              {t("services.adopt.preview")}
            </Button>
          </div>
        )}
      </div>
    </DialogContent>
  );
}

function Stepper({ step }: { step: AdoptStep }) {
  const { t } = useI18n();
  const at = ADOPT_STEPS.indexOf(step);
  return (
    <ol aria-label={t("services.adopt.steps")} className="flex items-center gap-2">
      {ADOPT_STEPS.map((s, i) => (
        <li key={s} aria-current={i === at ? "step" : undefined} className="flex min-w-0 flex-1 items-center gap-2">
          <span
            className={clsx(
              "grid size-6 shrink-0 place-items-center rounded-full border font-mono text-2xs transition-colors duration-normal",
              i < at ? "border-accent bg-accent text-fg-on-accent" : i === at ? "border-accent text-accent-fg shadow-[0_0_12px_var(--color-accent-glow)]" : "border-line text-fg-tertiary",
            )}
          >
            {i < at ? <Check aria-hidden className="size-3" /> : i + 1}
          </span>
          <span className={clsx("truncate text-xs", i === at ? "font-medium text-fg" : "text-fg-tertiary")}>{t(("services.adopt.step." + s) as MessageKey)}</span>
          {i < ADOPT_STEPS.length - 1 ? <span aria-hidden className={clsx("h-px flex-1", i < at ? "bg-accent" : "bg-line-subtle")} /> : null}
        </li>
      ))}
    </ol>
  );
}

function Choice({ selected, disabled, onClick, children }: { selected: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-disabled={disabled || undefined}
      onClick={disabled ? undefined : onClick}
      className={clsx(
        "flex w-full items-center gap-3 rounded-md border px-3 py-2.5 text-left transition-[border-color,background-color,box-shadow] duration-fast",
        selected ? "border-accent bg-accent-soft shadow-[0_0_0_1px_var(--color-accent-solid)]" : "border-line-subtle hover:border-line hover:bg-hover",
        disabled && "cursor-not-allowed opacity-55 hover:border-line-subtle hover:bg-transparent",
      )}
    >
      <span aria-hidden className={clsx("grid size-4 shrink-0 place-items-center rounded-full border", selected ? "border-accent" : "border-line-strong")}>
        {selected ? <span className="size-2 rounded-full bg-accent" /> : null}
      </span>
      {children}
    </button>
  );
}

function UnitStep({ candidates, error, retry, search, onPick }: { candidates?: readonly Candidate[]; error: unknown; retry: () => void; search: AdoptSearch; onPick: (c: Candidate) => void }) {
  const { t } = useI18n();
  const [q, setQ] = useState("");
  if (error && !candidates) return <ErrorCallout error={error} onRetry={retry} />;
  if (!candidates) return <Skeleton className="h-40 w-full" />;
  const shown = candidates.filter((c) => !q || (c.ref.unit + " " + c.summary).toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-fg-secondary">{t("services.adopt.unitHint")}</p>
      <SearchInput label={t("services.adopt.unitSearch")} clearLabel={t("services.search.clear")} placeholder="nginx.service" mono value={q} onChange={setQ} />
      {candidates.length === 0 ? (
        <p className="py-6 text-center text-sm text-fg-tertiary">{t("services.adopt.noCandidates")}</p>
      ) : (
        <div role="radiogroup" aria-label={t("services.adopt.step.unit")} className="flex flex-col gap-1.5">
          {shown.map((c) => (
            <Choice key={c.source + ":" + c.ref.unit} selected={search.ref === c.ref.unit} disabled={Boolean(c.blocked)} onClick={() => onPick(c)}>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-mono text-sm text-fg">{c.ref.unit}</span>
                <span className="block truncate font-mono text-2xs text-fg-tertiary">{c.summary}</span>
              </span>
              {c.blocked ? (
                <span className="inline-flex shrink-0 items-center gap-1 text-2xs text-fg-tertiary" title={c.blocked}>
                  <Lock aria-hidden className="size-3" />
                  {c.blocked}
                </span>
              ) : (
                <span className="shrink-0 rounded-full bg-inset px-2 font-mono text-2xs text-fg-tertiary">{c.source}</span>
              )}
            </Choice>
          ))}
        </div>
      )}
    </div>
  );
}

function ServiceStep({ services, unit, selected, onPick, error }: { services?: readonly Service[]; unit: string; selected?: string; onPick: (s: Service) => void; error: unknown }) {
  const { t } = useI18n();
  if (!services) return <Skeleton className="h-40 w-full" />;
  const targets = adoptTargets(services);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-fg-secondary">{t("services.adopt.serviceHint", { unit })}</p>
      {targets.length === 0 ? (
        <div className="flex flex-col gap-2 rounded-md border border-dashed border-line-strong p-4">
          <p className="flex items-center gap-2 text-sm font-medium text-fg-secondary">
            <Terminal aria-hidden className="size-4 text-accent-fg" />
            {t("services.adopt.noTargets")}
          </p>
          <p className="text-xs text-fg-tertiary">{t("services.adopt.noTargetsHint")}</p>
          <code className="rounded-sm bg-inset px-2 py-1 font-mono text-xs text-fg">airctl service create {"<name>"} --kind {"<kind>"}</code>
        </div>
      ) : (
        <div role="radiogroup" aria-label={t("services.adopt.step.service")} className="flex flex-col gap-1.5">
          {targets.map((s) => (
            <Choice key={s.name} selected={selected === s.name} onClick={() => onPick(s)}>
              <PhaseOrb phase={s.phase} size="sm" />
              <span className="min-w-0 flex-1 truncate font-mono text-sm text-fg">{s.name}</span>
              <span className="shrink-0 rounded-full bg-inset px-2 text-2xs text-fg-tertiary">{s.kind}</span>
            </Choice>
          ))}
        </div>
      )}
      {error ? <ErrorCallout error={error} /> : null}
    </div>
  );
}

function PreviewStep({ request, result }: { request: AdoptRequest; result: AdoptResult }) {
  const { t } = useI18n();
  const d = result.spec.desired;
  return (
    <div className="flex flex-col gap-4">
      <div className="relative overflow-hidden rounded-lg border border-line-subtle bg-inset p-4">
        <div aria-hidden className="glow-hero pointer-events-none absolute inset-0 opacity-60" />
        <div className="relative flex items-center gap-3">
          <span className="truncate font-mono text-sm text-fg">{request.ref.unit}</span>
          <span aria-hidden className="trail-line w-12 shrink-0" />
          <span className="truncate font-mono text-sm text-accent-fg">{request.name}</span>
        </div>
        <p className="relative mt-2 text-xs text-fg-secondary">{result.message}</p>
      </div>
      <Fields
        items={[
          [t("services.adopt.p.unit"), result.spec.unit || request.ref.unit, { mono: true }],
          [t("services.spec.kind"), request.kind],
          [t("services.adopt.p.desired"), <span key="d" className="font-mono text-xs">{[d.state, d.enabled === null ? null : d.enabled ? "enabled" : "disabled", d.policy].filter(Boolean).join(" · ")}</span>],
          [t("services.spec.dependsOn"), result.spec.dependsOn.join(", ") || null, { mono: true }],
          [t("services.spec.description"), result.spec.description],
          [t("services.adopt.p.digest"), <HashText key="h" value={result.preview} size={16} />],
        ]}
      />
      <p className="rounded-md bg-state-info-soft px-3 py-2 text-xs text-state-info">{t("services.adopt.previewNote")}</p>
    </div>
  );
}
