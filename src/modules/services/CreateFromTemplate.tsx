import { useState, type ReactNode } from "react";
import { clsx } from "clsx";
import { Database, Globe, Package, PackageCheck } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import { Button } from "../../components/base/Button";
import { DialogContent } from "../../components/base/Dialog";
import { Skeleton } from "../../primitive/loading";
import { TextField } from "../../components/base/TextField";
import { ActionButton } from "../../components/composite/ActionButton";
import { ErrorCallout } from "../../components/composite/ErrorCallout";
import { InlineError } from "../../components/composite/InlineError";
import { useHostQuery, queryMatchers, useActionMutation, queryKeys } from "../../api";
import { useSources } from "../../app/sources-context";
import { useCurrentHostId, useNavigation } from "../../routing";
import { PlacementFields } from "./PlacementFields";
import { useServiceRoots } from "../monitoring/public";
import { defaultHome, placementProblem } from "../monitoring/public";
import { serviceNameProblem, templateSpec, validPort, type TemplateEdit } from "./model";
import type { ServiceTemplate, ServiceCreateParams } from "../../contract/contract";

const ICON: Record<string, typeof Package> = { nginx: Globe, redis: Database, registry: PackageCheck };

/** 模板卡片：一行三张，选中的高亮；说明来自后端模板（英文原样），标题与要点有文案就用 */
export function TemplatePicker({ picked, onPick }: { picked: string | null; onPick: (t: ServiceTemplate) => void }) {
  const { t, tOr } = useI18n();
  const { services: source } = useSources();
  const templates = useHostQuery((n) => queryKeys.host.services.templates(n), (signal) => source.templates(signal));
  const list = templates.data;
  if (!list) return templates.isError ? <ErrorCallout error={templates.error} onRetry={templates.reload} /> : <Skeleton className="h-28 w-full" />;
  return (
    <div role="radiogroup" aria-label={t("services.template.pick")} className="grid grid-cols-1 gap-2 compact:grid-cols-3">
      {list.map((tpl) => {
        const Icon = ICON[tpl.id] ?? Package;
        const dk = tpl.spec.runtime.docker;
        const selected = picked === tpl.id;
        return (
          <button
            key={tpl.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onPick(tpl)}
            className={clsx(
              "group relative flex flex-col items-start gap-2 overflow-hidden rounded-lg border p-3 text-left transition-[border-color,transform,box-shadow] duration-normal hover:-translate-y-px",
              selected ? "border-accent bg-accent-soft shadow-[0_0_0_3px_var(--color-accent-tint)]" : "border-line-subtle bg-inset hover:border-line",
            )}
          >
            <span className={clsx("grid size-8 place-items-center rounded-md", selected ? "bg-accent text-fg-on-accent" : "bg-raised text-accent-fg")}>
              <Icon aria-hidden className="size-4" />
            </span>
            <span className="text-sm font-medium text-fg">{tOr("services.template." + tpl.id, tpl.id)}</span>
            <span className="font-mono text-2xs text-fg-tertiary">{dk?.image ?? tpl.spec.runtime.kind}</span>
            <span className="text-xs text-fg-secondary">{tOr("services.template." + tpl.id + ".desc", tpl.description)}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * 按模板新建（新建对话框的“从模板开始”）：模板是完整的受管容器契约，这里只改名字、主机端口和挂载来源（相对服务目录），其余照模板；
 * 交给 service.create（与自定义表单同一个入口，没有“按模板创建”的第二条路径）。新建的只是契约，安装在命令行或之后做。
 */
export function TemplateCreate({ modes, onClose }: { modes: ReactNode; onClose: () => void }) {
  const { t } = useI18n();
  const { services: source } = useSources();
  const { navigate } = useNavigation();
  const hostId = useCurrentHostId();
  const services = useHostQuery((n) => queryKeys.host.services.list(n), (signal) => source.list(signal));
  const [template, setTemplate] = useState<ServiceTemplate | null>(null);
  const [edit, setEdit] = useState<TemplateEdit | null>(null);
  const [error, setError] = useState<unknown>(null);
  const dk = template?.spec.runtime.docker;
  const nameProblem = edit?.name ? (serviceNameProblem(edit.name) ?? (services.data?.some((s) => s.name === edit.name) ? "taken" : null)) : null;
  const roots = useServiceRoots();
  // 模板不指定 home 时跟着后端的默认根
  const home = edit ? edit.home || defaultHome(roots) : "";
  const placeProblem = edit && roots ? placementProblem(roots, home, edit.group) : "root";
  const spec = template && edit ? templateSpec(template, { ...edit, home }) : null;
  const missing = !template || !edit ? t("services.template.pickFirst") : !edit.name ? t("services.create.needName") : nameProblem ? t(("services.name." + nameProblem) as MessageKey) : placeProblem ? t("services.placement.fix") : !spec ? t("services.template.fix") : undefined;
  const pick = (tpl: ServiceTemplate) => {
    setTemplate(tpl);
    setEdit({ name: tpl.id, home: tpl.spec.home ?? "", group: tpl.spec.group ?? "", ports: (tpl.spec.runtime.docker?.ports ?? []).map((p) => String(p.host)), mounts: (tpl.spec.runtime.docker?.mounts ?? []).map((m) => m.source) });
    setError(null);
  };
  const createService = useActionMutation({
    mutationFn: (spec: ServiceCreateParams) => source.create(spec),
    success: (_d, spec) => t("services.create.done", { name: spec.name }),
    errorToast: false,
    invalidate: [queryMatchers.hostServices, queryMatchers.hostDashboardServices],
    onSuccess: (_d, spec) => void navigate({ to: "/hosts/$hostId/services/$name", params: { hostId, name: spec.name } }),
    onError: (err) => setError(err.cause),
  });
  const create = async () => {
    if (!spec) return;
    setError(null);
    await createService.run(spec);
  };
  return (
    <DialogContent
      title={t("services.create.title")}
      description={t("services.template.desc")}
      width="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <ActionButton op="service.create" resource={spec?.name} params={spec ?? undefined} variant="primary" blocked={missing} question={spec ? t("services.create.question", { name: spec.name }) : undefined} onRun={() => void create()}>
            {t("services.create.submit")}
          </ActionButton>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {modes}
        <TemplatePicker picked={template?.id ?? null} onPick={pick} />
        {template && edit ? (
          <div className="flex flex-col gap-4">
            <TextField label={t("services.name")} mono spellCheck={false} autoComplete="off" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} description={t("services.name.hint")} error={nameProblem ? t(("services.name." + nameProblem) as MessageKey) : undefined} />
            <PlacementFields roots={roots} name={edit.name} home={home} group={edit.group} onChange={(p) => setEdit({ ...edit, ...p })} />
            {dk?.ports?.length ? (
              <fieldset className="flex flex-col gap-2">
                <legend className="type-label mb-1 text-fg-secondary">{t("services.template.ports")}</legend>
                <div className="grid grid-cols-1 gap-3 compact:grid-cols-2">
                  {dk.ports.map((p, i) => {
                    const v = edit.ports[i] ?? "";
                    return (
                      <TextField
                        key={i}
                        label={t("services.template.port", { port: p.container + "/" + p.proto })}
                        mono
                        inputMode="numeric"
                        autoComplete="off"
                        leading={<span className="font-mono text-2xs">{(p.host_ip || "0.0.0.0") + ":"}</span>}
                        value={v}
                        error={validPort(v) ? undefined : t("services.template.port.invalid")}
                        onChange={(e) => setEdit({ ...edit, ports: edit.ports.map((x, j) => (j === i ? e.target.value : x)) })}
                      />
                    );
                  })}
                </div>
              </fieldset>
            ) : null}
            {dk?.mounts?.length ? (
              <fieldset className="flex flex-col gap-2">
                <legend className="type-label mb-1 text-fg-secondary">{t("services.template.mounts")}</legend>
                {dk.mounts.map((m, i) => (
                  <TextField
                    key={i}
                    label={<span className="font-mono">{m.target}</span>}
                    mono
                    spellCheck={false}
                    autoComplete="off"
                    value={edit.mounts[i] ?? ""}
                    error={(edit.mounts[i] ?? "").trim() ? undefined : t("services.template.mount.empty")}
                    onChange={(e) => setEdit({ ...edit, mounts: edit.mounts.map((x, j) => (j === i ? e.target.value : x)) })}
                  />
                ))}
                <p className="text-xs text-fg-tertiary">{t("services.template.mounts.hint")}</p>
              </fieldset>
            ) : null}
            <p className="rounded-md bg-state-info-soft px-3 py-2 text-xs text-state-info">{t("services.template.note")}</p>
          </div>
        ) : null}
        {error ? <InlineError error={error} /> : null}
      </div>
    </DialogContent>
  );
}
