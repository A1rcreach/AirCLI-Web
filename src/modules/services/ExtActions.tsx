import { Eraser, Pause, Play, RefreshCcw, Scaling, Skull, Trash2, Undo2, Zap } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import { describeCause, useAvailability } from "../../access";
import { Button } from "../../components/base/Button";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { Select } from "../../components/base/Select";
import { Skeleton } from "../../components/base/Skeleton";
import { Switch } from "../../components/base/Switch";
import { TextField } from "../../components/base/TextField";
import { ActionButton } from "../../components/composite/ActionButton";
import { ErrorCallout } from "../../components/composite/ErrorCallout";
import { useRunAction } from "../../components/composite/run-action";
import { dataOf, useResource } from "../../primitive/async";
import { EXT_LABELED, EXT_PARAMS, extActions, type ExtAction, type ParamField } from "./ext";
import type { Service } from "./source";
import { useServicesSource } from "./services-source-context";

const ICONS: Record<string, ReactNode> = {
  "docker.pause": <Pause aria-hidden className="size-3.5" />,
  "docker.unpause": <Play aria-hidden className="size-3.5" />,
  "docker.kill": <Zap aria-hidden className="size-3.5" />,
  "docker.logs.clear": <Eraser aria-hidden className="size-3.5" />,
  "docker.remove": <Trash2 aria-hidden className="size-3.5" />,
  "docker.purge": <Skull aria-hidden className="size-3.5" />,
  "docker.recreate": <RefreshCcw aria-hidden className="size-3.5" />,
  "kube.scale": <Scaling aria-hidden className="size-3.5" />,
  "kube.rollout.undo": <Undo2 aria-hidden className="size-3.5" />,
};

const labeled = (key: string) => (EXT_LABELED as readonly string[]).includes(key);

/**
 * 运行时扩展写动作（后端 capabilities.ext 里这个服务现在能做的，声明在契约 extensions）。
 * 和生命周期按钮同一套规则（决定 30，不另做约束层）：能不能点是 capabilities.ext[名字]（后端已经把“只限 Deployment”“有 HPA 不能缩放”这类限制写进去并给原因）与权限快照，
 * 确认档位来自权限快照里那个 op 的档位（普通写点击确认，high 的写管理员长按）。有参数的先在对话框里填，对话框的确认按钮就是那个 ActionButton。
 * 不可撤销的动作隔开放在后面。
 */
export function ExtActions({ service: s, onDone }: { service: Service; onDone: () => void }) {
  const { t } = useI18n();
  const actions = extActions(s);
  if (actions.length === 0) return null;
  const firstFinal = actions.findIndex((a) => a.undo === "final");
  const group = s.runtime === "docker" || s.runtime === "kube" ? t(("services.ext.group." + s.runtime) as MessageKey) : t("services.ext.group");
  return (
    <div role="group" aria-label={group} className="flex flex-wrap items-center gap-1.5">
      <span className="type-overline mr-1">{group}</span>
      {actions.map((a, i) => (
        <span key={a.key} className={i === firstFinal && i > 0 ? "ml-2 border-l border-line-subtle pl-3.5" : undefined}>
          {(EXT_PARAMS[a.key] ?? []).length > 0 ? <ParamAction action={a} service={s} onDone={onDone} /> : <PlainAction action={a} service={s} onDone={onDone} />}
        </span>
      ))}
    </div>
  );
}

function useExt(action: ExtAction, s: Service, onDone: () => void) {
  const { t } = useI18n();
  const source = useServicesSource();
  const run = useRunAction();
  const known = labeled(action.key) ? action.key : null;
  const label = known ? t(("services.ext." + known) as MessageKey) : action.name;
  const question = known ? t(("services.ext.confirm." + known) as MessageKey, { name: s.name }) : label + " " + s.name + "？";
  const done = known ? t(("services.ext.done." + known) as MessageKey, { name: s.name }) : label + " " + s.name;
  const sup = s.capabilities?.ext[action.name];
  const blocked = sup?.ok ? undefined : sup?.reason || t("services.noCaps");
  const exec = async (params: Readonly<Record<string, string | boolean | number>>) => (await run(() => source.ext(s.name, action.op, params), done)) && (onDone(), true);
  return { label, question, blocked, exec, variant: action.danger === "high" ? ("danger" as const) : ("secondary" as const) };
}

function PlainAction({ action, service: s, onDone }: { action: ExtAction; service: Service; onDone: () => void }) {
  const x = useExt(action, s, onDone);
  return (
    <ActionButton op={action.op} resource={s.name} icon={ICONS[action.key]} variant={x.variant} blocked={x.blocked} question={x.question} onRun={() => void x.exec({})}>
      {x.label}
    </ActionButton>
  );
}

type Values = Record<string, string | boolean>;

/** 表单打开时的初值：number 的 from 取服务现在的值（副本数至少 1），别的空 */
const initial = (fields: readonly ParamField[], s: Service): Values =>
  Object.fromEntries(fields.flatMap((f) => (f.kind === "number" && f.from === "replicas" ? [[f.key, String(Math.max(f.min, s.kube?.replicas ?? 0))]] : [])));

function ParamAction({ action, service: s, onDone }: { action: ExtAction; service: Service; onDone: () => void }) {
  const { t } = useI18n();
  const x = useExt(action, s, onDone);
  const a = useAvailability(action.op, s.name);
  const fields = EXT_PARAMS[action.key] ?? [];
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Values>({});
  const reason = x.blocked ?? (a.state === "unavailable" ? describeCause(a.cause, t) : a.state === "pending" ? t("access.pending") : undefined);
  const set = (key: string, v: string | boolean) => setValues({ ...values, [key]: v });
  const checked = fields.map((f) => checkField(f, values[f.key], t));
  const params = Object.fromEntries(fields.flatMap((f, i) => (checked[i]?.value === undefined ? [] : [[f.key, checked[i].value]])));
  const problem = checked.find((c) => c.problem)?.problem;
  return (
    <>
      <Button variant={x.variant} icon={ICONS[action.key]} unavailableReason={reason} onClick={() => (setValues(initial(fields, s)), setOpen(true))}>
        {x.label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title={x.label + " " + s.name}
          description={x.question}
          width="sm"
          footer={
            <>
              <Button onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
              <ActionButton
                op={action.op}
                resource={s.name}
                variant={x.variant}
                blocked={x.blocked ?? problem}
                question={x.question}
                onRun={() => void x.exec(params).then((ok) => ok && setOpen(false))}
              >
                {x.label}
              </ActionButton>
            </>
          }
        >
          <div className="flex flex-col gap-4">
            {fields.map((f, i) => {
              const base = "services.ext.param." + action.key + "." + f.key;
              const label = t(base as MessageKey);
              const desc = t((base + ".desc") as MessageKey);
              if (f.kind === "flag") return <Switch key={f.key} label={label} description={desc} checked={values[f.key] === true} onCheckedChange={(v) => set(f.key, v)} />;
              if (f.kind === "revision") return <RevisionField key={f.key} service={s} label={label} description={desc} value={String(values[f.key] ?? "")} onChange={(v) => set(f.key, v)} />;
              const text = typeof values[f.key] === "string" ? String(values[f.key]) : "";
              return (
                <TextField
                  key={f.key}
                  label={label}
                  optional={f.kind === "text"}
                  mono={f.kind === "number" || f.mono}
                  type={f.kind === "number" ? "number" : undefined}
                  inputMode={f.kind === "number" ? "numeric" : undefined}
                  description={desc}
                  error={f.kind === "number" && checked[i]?.problem ? checked[i].problem : undefined}
                  value={text}
                  onChange={(e) => set(f.key, e.target.value)}
                />
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** 一个字段填的值：能传的值（空的不传）或不能传的原因 */
function checkField(f: ParamField, v: string | boolean | undefined, t: ReturnType<typeof useI18n>["t"]): { value?: string | boolean | number; problem?: string } {
  if (f.kind === "flag") return v === true ? { value: true } : {};
  const text = typeof v === "string" ? v.trim() : "";
  if (f.kind === "text") return text ? { value: text } : {};
  if (f.kind === "revision") return text ? { value: Number(text) } : { problem: t("services.ext.param.pickRevision") };
  const n = Number(text);
  return text && Number.isInteger(n) && n >= f.min && n <= f.max ? { value: n } : { problem: t("services.ext.param.range", { min: f.min, max: f.max }) };
}

/** 修订号：从工作负载的修订历史（kube.history 读）里选，当前的修订不能选（回滚到它没有意义） */
function RevisionField({ service: s, label, description, value, onChange }: { service: Service; label: string; description: string; value: string; onChange: (v: string) => void }) {
  const { t, format } = useI18n();
  const source = useServicesSource();
  const revisions = useResource((signal) => source.revisions(s.name, signal), [source, s.name]);
  const list = dataOf(revisions)?.filter((r) => !r.current);
  if (revisions.status === "error" && !list) return <ErrorCallout error={revisions.error} onRetry={revisions.reload} />;
  if (!list) return <Skeleton className="h-9 w-full" />;
  return (
    <Select
      label={label}
      description={list.length === 0 ? t("services.ext.param.noRevisions") : description}
      placeholder={t("services.ext.param.pickRevision")}
      value={value || undefined}
      onValueChange={onChange}
      options={list.map((r) => ({ value: String(r.revision), label: "#" + r.revision + " · " + r.images.join(", ") + (Date.parse(r.created) > 0 ? " · " + format.dateTime(Math.floor(Date.parse(r.created) / 1000)) : "") }))}
    />
  );
}
