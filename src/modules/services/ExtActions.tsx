import { Pause, Play, Skull, Eraser, Trash2, RefreshCcw, Zap } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import { describeCause, useAvailability } from "../../access";
import { Button } from "../../components/base/Button";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { Switch } from "../../components/base/Switch";
import { TextField } from "../../components/base/TextField";
import { ActionButton } from "../../components/composite/ActionButton";
import { useRunAction } from "../../components/composite/run-action";
import { EXT_LABELED, EXT_PARAMS, extActions, type ExtAction } from "./ext";
import type { Service } from "./source";
import { useServicesSource } from "./services-source-context";

const ICONS: Record<string, ReactNode> = {
  pause: <Pause aria-hidden className="size-3.5" />,
  unpause: <Play aria-hidden className="size-3.5" />,
  kill: <Zap aria-hidden className="size-3.5" />,
  "logs.clear": <Eraser aria-hidden className="size-3.5" />,
  remove: <Trash2 aria-hidden className="size-3.5" />,
  purge: <Skull aria-hidden className="size-3.5" />,
  recreate: <RefreshCcw aria-hidden className="size-3.5" />,
};

const labeled = (name: string) => (EXT_LABELED as readonly string[]).includes(name);

/**
 * 运行时扩展写动作（后端 capabilities.ext 里这个服务现在能做的，声明在契约 extensions）。
 * 和生命周期按钮同一套规则（决定 30，不另做约束层）：能不能点是 capabilities.ext[名字] 与权限快照，确认档位来自权限快照里那个 op 的档位
 * （普通写点击确认，high 的写管理员长按）。有参数的先在对话框里填，对话框的确认按钮就是那个 ActionButton。
 * 不可撤销的动作隔开放在后面。
 */
export function ExtActions({ service: s, onDone }: { service: Service; onDone: () => void }) {
  const { t } = useI18n();
  const actions = extActions(s);
  if (actions.length === 0) return null;
  const firstFinal = actions.findIndex((a) => a.undo === "final");
  return (
    <div role="group" aria-label={t("services.ext.group")} className="flex flex-wrap items-center gap-1.5">
      <span className="type-overline mr-1">{t("services.ext.group")}</span>
      {actions.map((a, i) => (
        <span key={a.name} className={i === firstFinal && i > 0 ? "ml-2 border-l border-line-subtle pl-3.5" : undefined}>
          {(EXT_PARAMS[a.name] ?? []).length > 0 ? <ParamAction action={a} service={s} onDone={onDone} /> : <PlainAction action={a} service={s} onDone={onDone} />}
        </span>
      ))}
    </div>
  );
}

function useExt(action: ExtAction, s: Service, onDone: () => void) {
  const { t } = useI18n();
  const source = useServicesSource();
  const run = useRunAction();
  const name = labeled(action.name) ? action.name : null;
  const label = name ? t(("services.ext." + name) as MessageKey) : action.name;
  const question = name ? t(("services.ext.confirm." + name) as MessageKey, { name: s.name }) : label + " " + s.name + "？";
  const done = name ? t(("services.ext.done." + name) as MessageKey, { name: s.name }) : label + " " + s.name;
  const sup = s.capabilities?.ext[action.name];
  const blocked = sup?.ok ? undefined : sup?.reason || t("services.noCaps");
  const exec = async (params: Readonly<Record<string, string | boolean>>) => (await run(() => source.ext(s.name, action.op, params), done)) && (onDone(), true);
  return { label, question, blocked, exec, variant: action.danger === "high" ? ("danger" as const) : ("secondary" as const) };
}

function PlainAction({ action, service: s, onDone }: { action: ExtAction; service: Service; onDone: () => void }) {
  const x = useExt(action, s, onDone);
  return (
    <ActionButton op={action.op} resource={s.name} icon={ICONS[action.name]} variant={x.variant} blocked={x.blocked} question={x.question} onRun={() => void x.exec({})}>
      {x.label}
    </ActionButton>
  );
}

function ParamAction({ action, service: s, onDone }: { action: ExtAction; service: Service; onDone: () => void }) {
  const { t } = useI18n();
  const x = useExt(action, s, onDone);
  const a = useAvailability(action.op, s.name);
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const reason = x.blocked ?? (a.state === "unavailable" ? describeCause(a.cause, t) : a.state === "pending" ? t("access.pending") : undefined);
  const params = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== "" && v !== false));
  return (
    <>
      <Button variant={x.variant} icon={ICONS[action.name]} unavailableReason={reason} onClick={() => (setValues({}), setOpen(true))}>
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
                blocked={x.blocked}
                question={x.question}
                onRun={() => void x.exec(params).then((ok) => ok && setOpen(false))}
              >
                {x.label}
              </ActionButton>
            </>
          }
        >
          <div className="flex flex-col gap-4">
            {(EXT_PARAMS[action.name] ?? []).map((f) => {
              const label = t(("services.ext.param." + action.name + "." + f.key) as MessageKey);
              return f.kind === "flag" ? (
                <Switch key={f.key} label={label} description={t(("services.ext.param." + action.name + "." + f.key + ".desc") as MessageKey)} checked={values[f.key] === true} onCheckedChange={(v) => setValues({ ...values, [f.key]: v })} />
              ) : (
                <TextField
                  key={f.key}
                  label={label}
                  optional
                  mono={f.mono}
                  description={t(("services.ext.param." + action.name + "." + f.key + ".desc") as MessageKey)}
                  value={typeof values[f.key] === "string" ? String(values[f.key]) : ""}
                  onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
                />
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
