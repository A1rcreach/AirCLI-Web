import { useContext, useId, useState, type ReactNode } from "react";
import { clsx } from "clsx";
import { ArrowDownToLine, ArrowLeft, ArrowRight, Check, Eye, Link2, Lock, PackagePlus } from "lucide-react";
import { EmptyState } from "../../components/composite/EmptyState";
import { formatDuration } from "../../i18n/format";
import { useI18n } from "../../i18n/i18n-context";
import type { Locale, MessageKey } from "../../i18n/locale";
import { Button } from "../../components/base/Button";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { Skeleton } from "../../components/base/Skeleton";
import { Switch } from "../../components/base/Switch";
import { ActionButton } from "../../components/composite/ActionButton";
import { ErrorCallout } from "../../components/composite/ErrorCallout";
import { InlineError } from "../../components/composite/InlineError";
import { Fields } from "../../components/composite/Fields";
import { HashText } from "../../components/composite/HashText";
import { ListDetailContext } from "../../components/composite/list-detail";
import { SearchInput } from "../../components/composite/SearchInput";
import { useRunAction } from "../../components/composite/run-action";
import { dataOf, useResource } from "../../primitive/async";
import { describeCause, useAvailability } from "../../access";
import { BuiltinServiceRoot } from "../../contract/contract";
import { useNavigation } from "../../routing";
import { NewServiceButton } from "./CreateService";
import { PhaseOrb, RuntimeChip } from "./labels";
import type { AdoptRequest, AdoptResult, Candidate, ProcessInfo, Service } from "./source";
import { PlacementFields } from "./PlacementFields";
import { useServiceRoots } from "../monitoring/use-service-roots";
import { placementProblem } from "../monitoring/roots";
import { ADOPT_STEPS, ADOPT_INTENTS, adoptTargets, candidateBlock, candidateMatches, isAutoObserved, placementText, candidateObject, commandLine, refName, serviceNameProblem, suggestedName, suggestedProcessName, suggestedWorkloadName, type AdoptSearch, type AdoptStep } from "./model";
import { useServicesSource } from "./services-source-context";

/**
 * 收养向导（对话框，头和底部按钮固定、中间滚动）：选对象（systemd unit、Docker 容器或 compose 项目、工作负载、进程）→ 选目标服务（unit）或命名服务（其余）→ 预览 → 确认。
 * 已被服务认领的 Docker 对象与工作负载只能用认领它的服务名：自动发现登记的就是接管（转为收养并固定，发现不再刷新或回收它），其余是换绑。
 * 进程收养新建服务时选服务目录的位置（受管服务根与分组）；容器、compose 项目与工作负载没有服务目录。
 * 预览是 service.adopt 的 dry run，不改任何东西；只有用户在预览之后点确认，才带着预览摘要发正式请求。
 * 不会自动收养：预览和确认是两次明确的点击，预览之后对象有变化时后端拒绝（要重新预览）。
 */
export function AdoptWizard({ search }: { search: AdoptSearch }) {
  const i18n = useI18n();
  const { t } = i18n;
  const { navigate } = useNavigation();
  const a = useAvailability("service.candidates");
  const close = () => void navigate({ to: "/services" });
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : close())}>
      {a.state === "available" ? (
        <WizardBody search={search} onClose={close} />
      ) : (
        <DialogContent title={t("services.adopt.title")} width="lg" footer={<Button onClick={close}>{t("common.close")}</Button>}>
          {a.state === "unavailable" ? describeCause(a.cause, i18n) : <Skeleton className="h-10 w-full" />}
        </DialogContent>
      )}
    </Dialog>
  );
}

function WizardBody({ search, onClose }: { search: AdoptSearch; onClose: () => void }) {
  const i18n = useI18n();
  const { t } = i18n;
  const source = useServicesSource();
  const { navigate } = useNavigation();
  const run = useRunAction();
  const list = useContext(ListDetailContext);
  const candidates = useResource((signal) => source.candidates(signal), [source]);
  const services = useResource((signal) => source.list(signal), [source]);
  const [preview, setPreview] = useState<{ key: string; result: AdoptResult } | null>(null);
  const [previewError, setPreviewError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const step = search.step ?? "object";
  const go = (patch: AdoptSearch, replace = false) => void navigate({ to: "/services/adopt", search: { ...search, ...patch }, replace });

  const all = dataOf(services) ?? [];
  const roots = useServiceRoots();
  const claimedUnit = (service: string) => t("services.adopt.claimedUnit", { name: service });
  const candidate = (dataOf(candidates)?.candidates ?? []).find((c) => candidateMatches(c, search.source, search.ref) && !candidateBlock(c, claimedUnit));
  const sourceKind = candidate?.source;
  const container = sourceKind === "container";
  const compose = sourceKind === "compose";
  const processSource = sourceKind === "process";
  const workloadSource = sourceKind === "workload";
  const workload = candidate?.ref.workload ?? null;
  const named = container || compose || processSource || workloadSource;
  const proc = candidate?.process ?? null;
  const object = candidate ? candidateObject(candidate) : (search.ref ?? "");
  const objectLabel = processSource ? t("services.adopt.objectProcess", { pid: object }) : object;
  // unit：目标是已创建、未安装的服务（名字和类型取自它）。
  // 容器与进程：名字和类型由用户定。容器：同名的 docker 服务已在就是换绑；进程：名字是已创建、未安装的 managed 服务就交给它（契约必须一致）
  const unitTarget = sourceKind === "unit" ? adoptTargets(all).find((s) => s.name === search.target) : undefined;
  // 已被认领的对象只能用认领它的服务名（接管或换绑）：名字锁定
  const claimer = candidate?.service ? all.find((s) => s.name === candidate.service) : undefined;
  const name = claimer ? claimer.name : named ? (search.target ?? (!dataOf(services) ? "" : candidate && (container || compose) ? suggestedName(candidate.ref, all) : workload ? suggestedWorkloadName(workload, all) : proc ? suggestedProcessName(proc) : "")) : (unitTarget?.name ?? "");
  const reusable = claimer
    ? claimer
    : container
    ? all.find((s) => s.runtime === "docker" && s.ref.container === object && s.name === name)
    : compose
    ? all.find((s) => s.runtime === "docker" && s.ref.project === object && s.name === name)
    : workloadSource
      ? all.find((s) => s.runtime === "kube" && s.ref.workload && refName(s.ref) === object && s.name === name)
      : processSource
      ? adoptTargets(all).find((s) => s.name === name)
      : undefined;
  const clash = named ? all.find((s) => s.name === name && s !== reusable) : undefined;
  // 只有进程收养新建服务时选服务目录的位置；交给已有服务时沿用它的
  const placing = processSource && !reusable;
  const home = placing ? (search.home ?? BuiltinServiceRoot) : "";
  const group = placing ? (search.group ?? "") : "";
  const placeProblem = placing ? (roots ? placementProblem(roots, home, group) : "root") : null;
  const env = processSource && proc && !reusable ? (search.env ?? []).filter((n) => proc.envNames.includes(n)) : [];
  const nameProblem = named ? (serviceNameProblem(name) ?? (clash ? "taken" : null)) : null;
  const request: AdoptRequest | null =
    candidate && name && !nameProblem && !placeProblem && (named || unitTarget) ? { source: candidate.source, ref: candidate.ref, process: proc ? { pid: proc.pid, start: proc.start } : null, env, name, home, group } : null;
  const key = request ? [request.source, object, proc?.start ?? "", request.name, request.home, request.group, env.join(",")].join("|") : "";
  const current = preview && preview.key === key ? preview.result : null;
  const missing = !candidate ? t("services.adopt.pickObject") : nameProblem ? t(("services.name." + nameProblem) as MessageKey) : placeProblem ? t("services.placement.fix") : !request ? t("services.adopt.pickService") : undefined;
  const takeover = claimer && isAutoObserved(claimer) ? <Note>{t("services.adopt.takeover", { name: claimer.name })}</Note> : null;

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
    if (await run(() => source.adopt(request, current.preview), t("services.adopt.done", { object: objectLabel, name: request.name }))) {
      list?.reload();
      void navigate({ to: "/services/$name", params: { name: request.name } });
    }
  };

  const back = step === "service" ? "object" : step === "preview" ? "service" : null;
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
        {step === "object" ? (
          <Button variant="primary" icon={<ArrowRight aria-hidden className="size-3.5" />} unavailableReason={candidate ? undefined : t("services.adopt.pickObject")} onClick={() => go({ step: "service" })}>
            {t("services.adopt.next")}
          </Button>
        ) : step === "service" ? (
          <Button variant="primary" loading={busy} icon={<Eye aria-hidden className="size-3.5" />} unavailableReason={missing} onClick={() => void runPreview()}>
            {t("services.adopt.preview")}
          </Button>
        ) : (
          <ActionButton
            op="service.adopt"
            resource={request?.name}
            variant="primary"
            icon={<ArrowDownToLine aria-hidden className="size-3.5" />}
            blocked={missing ?? (!current ? t("services.adopt.previewFirst") : undefined)}
            question={request ? t(processSource ? "services.adopt.questionProcess" : "services.adopt.question", { object: objectLabel, name: request.name }) : undefined}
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
        {step === "object" ? (
          <ObjectStep candidates={dataOf(candidates)?.candidates} error={candidates.status === "error" ? candidates.error : null} retry={candidates.reload} search={search} onPick={(c) => go({ source: c.source, ref: candidateObject(c), target: undefined, home: undefined, group: undefined, env: undefined }, true)} />
        ) : step === "service" && container ? (
          <NamingStep intro={t("services.adopt.containerHint", { container: object })} loaded={Boolean(dataOf(services))} name={name} nameLocked={Boolean(claimer)} problem={nameProblem} onName={(v) => go({ target: v }, true)} error={previewError}>
            {takeover ?? (reusable ? <Note>{t("services.adopt.rebind", { name: reusable.name, container: object })}</Note> : null)}
            <p className="text-xs text-fg-tertiary">{t("services.adopt.containerNote")}</p>
          </NamingStep>
        ) : step === "service" && compose ? (
          <NamingStep intro={t("services.adopt.composeHint", { project: object })} loaded={Boolean(dataOf(services))} name={name} nameLocked={Boolean(claimer)} problem={nameProblem} onName={(v) => go({ target: v }, true)} error={previewError}>
            {takeover ?? (reusable ? <Note>{t("services.adopt.rebindCompose", { name: reusable.name, project: object })}</Note> : null)}
            <p className="text-xs text-fg-tertiary">{t("services.adopt.composeNote")}</p>
          </NamingStep>
        ) : step === "service" && workloadSource ? (
          <NamingStep intro={t("services.adopt.workloadHint", { workload: object })} loaded={Boolean(dataOf(services))} name={name} nameLocked={Boolean(claimer)} problem={nameProblem} onName={(v) => go({ target: v }, true)} error={previewError}>
            {takeover ?? (reusable ? <Note>{t("services.adopt.rebindWorkload", { name: reusable.name, workload: object })}</Note> : null)}
            {candidate?.observed ? <Note>{t("services.adopt.observedNote", { observed: candidate.observed })}</Note> : null}
            <p className="text-xs text-fg-tertiary">{t("services.adopt.workloadNote")}</p>
          </NamingStep>
        ) : step === "service" && processSource && proc ? (
          <NamingStep intro={t("services.adopt.processHint", { pid: object })} loaded={Boolean(dataOf(services))} name={name} nameLocked={Boolean(claimer)} problem={nameProblem} onName={(v) => go({ target: v, env: undefined }, true)} error={previewError}>
            {reusable ? (
              <Note>{t("services.adopt.processExisting", { name: reusable.name })}</Note>
            ) : (
              <>
                <PlacementFields roots={roots} name={name} home={home} group={group} onChange={(p) => go({ home: p.home === BuiltinServiceRoot ? undefined : p.home, group: p.group || undefined }, true)} />
                <EnvPicker names={proc.envNames} selected={env} onChange={(next) => go({ env: next.length ? next : undefined }, true)} />
              </>
            )}
            <p className="text-xs text-fg-tertiary">{t("services.adopt.processNote", { cwd: proc.cwd })}</p>
          </NamingStep>
        ) : step === "service" ? (
          <ServiceStep services={dataOf(services)} unit={object} selected={search.target} onPick={(s) => go({ target: s.name }, true)} error={previewError} />
        ) : current && request ? (
          <PreviewStep request={request} result={current} />
        ) : (
          <div className="flex flex-col items-start gap-3">
            <p className="text-sm text-fg-secondary">{t("services.adopt.previewMissing")}</p>
            {previewError ? <InlineError error={previewError} /> : null}
            <Button icon={<Eye aria-hidden className="size-3.5" />} loading={busy} unavailableReason={missing} onClick={() => void runPreview()}>
              {t("services.adopt.preview")}
            </Button>
          </div>
        )}
      </div>
    </DialogContent>
  );
}

function Stepper({ step }: { step: AdoptStep }) {
  const i18n = useI18n();
  const { t } = i18n;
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

/** 第一步：选对象。unit、容器、进程分组（只有出现的来源才有组），blocked 的灰掉并写后端给的原因 */
function ObjectStep({ candidates, error, retry, search, onPick }: { candidates?: readonly Candidate[]; error: unknown; retry: () => void; search: AdoptSearch; onPick: (c: Candidate) => void }) {
  const i18n = useI18n();
  const { t, locale } = i18n;
  const [q, setQ] = useState("");
  const claimedUnit = (service: string) => t("services.adopt.claimedUnit", { name: service });
  if (error && !candidates) return <ErrorCallout error={error} onRetry={retry} />;
  if (!candidates) return <Skeleton className="h-40 w-full" />;
  const shown = candidates.filter((c) => !q || (candidateObject(c) + " " + c.summary + " " + (c.process ? commandLine(c.process) + " " + c.process.user : "")).toLowerCase().includes(q.toLowerCase()));
  const groups = (["unit", "container", "compose", "workload", "process"] as const).map((src) => [src, shown.filter((c) => c.source === src)] as const).filter(([, list]) => list.length > 0);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-fg-secondary">{t("services.adopt.objectHint")}</p>
      <SearchInput label={t("services.adopt.objectSearch")} clearLabel={t("services.search.clear")} placeholder="nginx.service / grafana / default/deployment/web / node" mono value={q} onChange={setQ} />
      {candidates.length === 0 ? (
        <p className="py-6 text-center text-sm text-fg-tertiary">{t("services.adopt.noCandidates")}</p>
      ) : (
        <div role="radiogroup" aria-label={t("services.adopt.step.object")} className="flex flex-col gap-4">
          {groups.map(([src, list]) => (
            <section key={src} aria-label={t(("services.adopt.group." + src) as MessageKey)} className="flex flex-col gap-1.5">
              <h3 className="type-overline flex items-center gap-2">
                {t(("services.adopt.group." + src) as MessageKey)}
                <span className="font-mono text-fg-tertiary">{list.length}</span>
              </h3>
              {list.map((c) => (
                <Choice key={c.source + ":" + candidateObject(c)} selected={candidateMatches(c, search.source, search.ref)} disabled={Boolean(candidateBlock(c, claimedUnit))} onClick={() => onPick(c)}>
                  {c.process ? (
                    <ProcessRow p={c.process} locale={locale} />
                  ) : (
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2">
                        <span className="truncate font-mono text-sm text-fg">{refName(c.ref)}</span>
                        {c.ref.containerId ? <span className="shrink-0 font-mono text-2xs text-fg-tertiary">{c.ref.containerId.slice(0, 12)}</span> : null}
                      </span>
                      <span className="block truncate font-mono text-2xs text-fg-tertiary">{c.summary}</span>
                    </span>
                  )}
                  {candidateBlock(c, claimedUnit) ? (
                    <span className="inline-flex max-w-[45%] shrink-0 items-start gap-1 text-2xs text-fg-tertiary" title={candidateBlock(c, claimedUnit)}>
                      <Lock aria-hidden className="mt-px size-3 shrink-0" />
                      {candidateBlock(c, claimedUnit)}
                    </span>
                  ) : c.service ? (
                    <span className="inline-flex max-w-[45%] shrink-0 items-start gap-1 text-2xs text-state-info" title={c.service}>
                      <Link2 aria-hidden className="mt-px size-3 shrink-0" />
                      {t("services.adopt.claimedBy", { name: c.service })}
                    </span>
                  ) : c.observed ? (
                    <span className="inline-flex max-w-[45%] shrink-0 items-start gap-1 text-2xs text-state-warning" title={c.observed}>
                      <Eye aria-hidden className="mt-px size-3 shrink-0" />
                      {t("services.adopt.observed", { observed: c.observed })}
                    </span>
                  ) : null}
                </Choice>
              ))}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

/** 进程候选一行：PID、命令、用户、已运行多久、子进程数与端口，工作目录一行，cgroup 一行（它在哪个会话或 scope 里） */
function ProcessRow({ p, locale }: { p: ProcessInfo; locale: Locale }) {
  const i18n = useI18n();
  const { t } = i18n;
  return (
    <span className="min-w-0 flex-1">
      <span className="flex items-baseline gap-2">
        <span className="shrink-0 rounded-sm bg-inset px-1.5 font-mono text-2xs text-fg-secondary">{"pid " + p.pid}</span>
        <span className="truncate font-mono text-sm text-fg">{commandLine(p)}</span>
      </span>
      <span className="block truncate font-mono text-2xs text-fg-tertiary">
        {[p.user || "uid " + p.uid, t("services.adopt.age", { age: formatDuration(locale, p.ageSec) }), p.tree.length ? t("services.adopt.descendants", { n: p.tree.length }) : "", p.ports.length ? t("services.adopt.listens", { ports: p.ports.join(", ") }) : ""].filter(Boolean).join(" · ")}
      </span>
      <span className="block truncate font-mono text-2xs text-fg-tertiary">{p.cwd}</span>
      <span className="block truncate font-mono text-2xs text-fg-tertiary">{p.cgroup}</span>
    </span>
  );
}

function ServiceStep({ services, unit, selected, onPick, error }: { services?: readonly Service[]; unit: string; selected?: string; onPick: (s: Service) => void; error: unknown }) {
  const i18n = useI18n();
  const { t } = i18n;
  if (!services) return <Skeleton className="h-40 w-full" />;
  const targets = adoptTargets(services);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-fg-secondary">{t("services.adopt.serviceHint", { unit })}</p>
      {targets.length === 0 ? (
        <EmptyState size="sm" icon={<PackagePlus className="size-5" />} title={t("services.adopt.noTargets")} description={t("services.adopt.noTargetsHint")} actions={<NewServiceButton />} />
      ) : (
        <div role="radiogroup" aria-label={t("services.adopt.step.service")} className="flex flex-col gap-1.5">
          {targets.map((s) => (
            <Choice key={s.name} selected={selected === s.name} onClick={() => onPick(s)}>
              <PhaseOrb phase={s.phase} size="sm" />
              <span className="min-w-0 flex-1 truncate font-mono text-sm text-fg">{s.name}</span>
              {placementText(s) ? <span className="shrink-0 rounded-full bg-inset px-2 font-mono text-2xs text-fg-tertiary">{placementText(s)}</span> : null}
            </Choice>
          ))}
        </div>
      )}
      {error ? <InlineError error={error} /> : null}
    </div>
  );
}

function Note({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-md border border-state-info/40 bg-state-info-soft px-3 py-2 text-xs text-state-info">
      <Link2 aria-hidden className="mt-0.5 size-3.5 shrink-0" />
      {children}
    </p>
  );
}

/**
 * 第二步（容器、compose 项目、工作负载、进程）：不需要先创建服务，名字由用户定；格式、保留名和是否被占用即时提示，最终以服务端为准。
 * 已被服务认领的对象名字锁定为认领它的服务（接管或换绑）。容器：名字默认取容器名；进程：名字默认取程序文件名，是已创建未安装的 managed 服务时交给它。
 */
function NamingStep({ intro, loaded, name, nameLocked, problem, onName, error, children }: { intro: string; loaded: boolean; name: string; nameLocked: boolean; problem: string | null; onName: (v: string) => void; error: unknown; children?: ReactNode }) {
  const i18n = useI18n();
  const { t } = i18n;
  const id = useId();
  if (!loaded) return <Skeleton className="h-40 w-full" />;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-fg-secondary">{intro}</p>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id + "-name"} className="text-xs font-medium text-fg-secondary">
          {t("services.name")}
        </label>
        <input
          id={id + "-name"}
          value={name}
          readOnly={nameLocked}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={problem ? true : undefined}
          aria-describedby={id + "-name-hint"}
          onChange={(e) => onName(e.target.value)}
          className={clsx("h-9 rounded-sm border bg-inset px-3 font-mono text-sm text-fg outline-none transition-colors focus:border-accent read-only:opacity-70", problem ? "border-state-danger" : "border-line")}
        />
        <p id={id + "-name-hint"} className={clsx("text-xs", problem ? "text-state-danger" : "text-fg-tertiary")}>
          {problem ? t(("services.name." + problem) as MessageKey) : nameLocked ? t("services.adopt.nameLocked") : t("services.name.hint")}
        </p>
      </div>
      {children}
      {error ? <InlineError error={error} /> : null}
    </div>
  );
}

/** 进程的环境变量：只列名字，开关就是“带进服务契约”；值前端从来拿不到 */
function EnvPicker({ names, selected, onChange }: { names: readonly string[]; selected: readonly string[]; onChange: (next: string[]) => void }) {
  const i18n = useI18n();
  const { t } = i18n;
  if (!names.length) return <p className="text-xs text-fg-tertiary">{t("services.adopt.envNone")}</p>;
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-xs font-medium text-fg-secondary">{t("services.adopt.env", { n: selected.length, total: names.length })}</legend>
      <p className="text-xs text-fg-tertiary">{t("services.adopt.envHint")}</p>
      <div className="flex max-h-44 flex-col gap-2 overflow-y-auto rounded-md border border-line-subtle bg-inset p-3">
        {names.map((n) => (
          <Switch key={n} label={<span className="font-mono text-xs">{n}</span>} checked={selected.includes(n)} onCheckedChange={(on) => onChange(on ? [...selected, n] : selected.filter((x) => x !== n))} />
        ))}
      </div>
    </fieldset>
  );
}

/** 后端的计划步骤，按它回答的顺序；每步是一个意图名，认得的写成人话，不认得的原样显示 */
function PlanSteps({ request, result }: { request: AdoptRequest; result: AdoptResult }) {
  const i18n = useI18n();
  const { t } = i18n;
  const vars = { pid: result.process?.pid ?? 0, n: result.process?.tree.length ?? 0, name: request.name };
  return (
    <section aria-label={t("services.adopt.plan")} className="flex flex-col gap-2">
      <h3 className="type-overline">{t("services.adopt.plan")}</h3>
      <ol className="flex flex-col gap-1.5">
        {result.steps.map((s, i) => (
          <li key={i} className="flex items-start gap-3 text-sm text-fg-secondary">
            <span aria-hidden className="mt-px grid size-5 shrink-0 place-items-center rounded-full border border-line font-mono text-2xs text-fg-tertiary">
              {i + 1}
            </span>
            <span>{(ADOPT_INTENTS as readonly string[]).includes(s) ? t(("services.adopt.intent." + s) as MessageKey, vars) : s}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function PreviewStep({ request, result }: { request: AdoptRequest; result: AdoptResult }) {
  const i18n = useI18n();
  const { t, locale } = i18n;
  const d = result.spec.desired;
  const container = request.source === "container";
  const compose = request.source === "compose";
  const wl = result.spec.workload;
  const { process: proc, exec } = result;
  const desired = <span key="d" className="font-mono text-xs">{[d.state, d.enabled === null ? null : d.enabled ? "enabled" : "disabled", d.policy].filter(Boolean).join(" · ")}</span>;
  return (
    <div className="flex flex-col gap-4">
      <div className="relative overflow-hidden rounded-lg border border-line-subtle bg-inset p-4">
        <div aria-hidden className="glow-hero pointer-events-none absolute inset-0 opacity-60" />
        <div className="relative flex items-center gap-3">
          {proc ? <RuntimeChip runtime="process" /> : <RuntimeChip runtime={request.ref.kind} />}
          <span className="truncate font-mono text-sm text-fg">{proc ? "pid " + proc.pid : refName(request.ref)}</span>
          <span aria-hidden className="trail-line w-12 shrink-0" />
          <span className="truncate font-mono text-sm text-accent-fg">{request.name}</span>
        </div>
        <p className="relative mt-2 text-xs text-fg-secondary">{result.message}</p>
      </div>
      {proc && exec ? (
        <>
          <Fields
            items={[
              [t("services.adopt.p.command"), exec.argv.join(" "), { mono: true }],
              [t("services.adopt.p.workdir"), exec.workingDir || ".", { mono: true }],
              [t("services.adopt.p.runas"), exec.user + ":" + exec.group, { mono: true }],
              [t("services.adopt.p.env"), exec.envNames.join(", ") || t("services.adopt.p.envNone"), { mono: true }],
              [t("services.adopt.p.stops"), t("services.adopt.p.stopsValue", { pid: proc.pid, n: proc.tree.length }), { mono: true }],
              [t("services.adopt.p.ports"), proc.ports.join(", ") || null, { mono: true }],
              [t("services.adopt.p.cgroup"), proc.cgroup, { mono: true }],
              [t("services.adopt.p.age"), formatDuration(locale, proc.ageSec)],
              [t("services.spec.placement"), placementText(result.spec) || null, { mono: true }],
              [t("services.adopt.p.desired"), desired],
              [t("services.adopt.p.digest"), <HashText key="h" value={result.preview} size={16} />],
            ]}
          />
          <PlanSteps request={request} result={result} />
          {result.notes.length ? (
            <section aria-label={t("services.adopt.notes")} className="flex flex-col gap-1.5">
              <h3 className="type-overline">{t("services.adopt.notes")}</h3>
              <ul className="flex flex-col gap-1 text-xs text-fg-secondary">
                {result.notes.map((n) => (
                  <li key={n} className="flex items-start gap-2">
                    <span aria-hidden className="mt-1.5 size-1 shrink-0 rounded-full bg-fg-tertiary" />
                    {n}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : (
        <Fields
          items={[
            ...(wl
              ? ([
                  [t("services.adopt.p.workload"), wl.kind + " · " + wl.namespace + "/" + wl.name, { mono: true }],
                  [t("services.kube.uid"), wl.uid ? <HashText key="uid" value={wl.uid} size={16} /> : null],
                  [t("services.adopt.p.replicas"), wl.kind === "daemonset" ? null : wl.replicas, { mono: true }],
                ] as const)
              : compose
              ? ([
                  [t("services.fact.project"), result.spec.project || refName(request.ref), { mono: true }],
                ] as const)
              : container
              ? ([
                  [t("services.adopt.p.container"), result.spec.container || refName(request.ref), { mono: true }],
                  [t("services.dk.id"), result.spec.containerId ? <HashText key="id" value={result.spec.containerId} size={16} /> : null],
                  [t("services.fact.restartPolicy"), result.spec.restart, { mono: true }],
                ] as const)
              : ([[t("services.adopt.p.unit"), result.spec.unit || refName(request.ref), { mono: true }]] as const)),
            [t("services.spec.placement"), placementText(result.spec) || null, { mono: true }],
            [t("services.adopt.p.desired"), desired],
            [t("services.spec.dependsOn"), result.spec.dependsOn.join(", ") || null, { mono: true }],
            [t("services.spec.description"), result.spec.description],
            [t("services.adopt.p.digest"), <HashText key="h" value={result.preview} size={16} />],
          ]}
        />
      )}
      {proc && exec ? null : <PlanSteps request={request} result={result} />}
      <p className="rounded-md bg-state-info-soft px-3 py-2 text-xs text-state-info">{t(proc ? "services.adopt.previewNoteProcess" : container ? "services.adopt.previewNoteContainer" : compose ? "services.adopt.previewNoteCompose" : wl ? "services.adopt.previewNoteWorkload" : "services.adopt.previewNote")}</p>
    </div>
  );
}
