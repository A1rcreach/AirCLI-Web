import { Cable, Eraser, Hammer, Pause, Play, RefreshCcw, Scaling, Skull, Trash2, Undo2, Unplug, Zap } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { clsx } from "clsx";
import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import { describeCause, useAvailability } from "../../access";
import { Button } from "../../components/base/Button";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { ActionButton } from "../../components/composite/ActionButton";
import { InlineError } from "../../components/composite/InlineError";
import { useRunAction } from "../../components/composite/run-action";
import { useToast } from "../../components/base/toast-context";
import { currentOf, extActions, paramSourceOp, type ExtAction, type ExtArgs, type ExtParam } from "./ext";
import { ExtFields } from "./ExtForm";
import { useExtForm } from "./ext-form";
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
  "docker.compose.rebuild": <Hammer aria-hidden className="size-3.5" />,
  "docker.network.connect": <Cable aria-hidden className="size-3.5" />,
  "docker.network.disconnect": <Unplug aria-hidden className="size-3.5" />,
  "kube.scale": <Scaling aria-hidden className="size-3.5" />,
  "kube.rollout.undo": <Undo2 aria-hidden className="size-3.5" />,
};

/**
 * 运行时扩展写动作（后端 capabilities.ext 里这个服务现在能做的，声明在契约 extensions）。
 * 和生命周期按钮同一套规则（决定 30，不另做约束层）：能不能点是 capabilities.ext[名字]（后端已经把“只限 Deployment”“有 HPA 不能缩放”这类限制写进去并给原因）与权限快照，
 * 确认档位来自权限快照里那个 op 的档位（普通写点击确认，high 的写管理员长按）。有参数的先在对话框里填，对话框的确认按钮就是那个 ActionButton。
 * 不可撤销的动作隔开放在后面。
 */
export function ExtActions({ service: s, onDone, strip }: { service: Service; onDone: () => void; /** 窄屏按钮带：不折行，与生命周期按钮之间一道分组线 */ strip?: boolean }) {
  const i18n = useI18n();
  const { t } = i18n;
  const actions = extActions(s);
  if (actions.length === 0) return null;
  const firstFinal = actions.findIndex((a) => a.undo === "final");
  const group = s.runtime === "docker" || s.runtime === "kube" ? t(("services.ext.group." + s.runtime) as MessageKey) : t("services.ext.group");
  return (
    <div role="group" aria-label={group} className={clsx("flex items-center gap-1.5", strip ? "shrink-0 flex-nowrap border-l border-line-subtle pl-3" : "flex-wrap")}>
      <span className="type-overline mr-1 whitespace-nowrap">{group}</span>
      {actions.map((a, i) => (
        <span key={a.key} className={clsx("shrink-0", i === firstFinal && i > 0 && (strip ? "ml-1 border-l border-line-subtle pl-2.5" : "ml-2 border-l border-line-subtle pl-3.5"))}>
          {a.params.length > 0 ? <ParamAction action={a} service={s} onDone={onDone} /> : <PlainAction action={a} service={s} onDone={onDone} />}
        </span>
      ))}
    </div>
  );
}

function useExt(action: ExtAction, s: Service, onDone: () => void) {
  const i18n = useI18n();
  const { t, tOr } = i18n;
  const source = useServicesSource();
  const run = useRunAction();
  // 文案按 运行时.名字 找；后端新增的扩展还没有文案时用它声明的名字
  const label = tOr("services.ext." + action.key, action.name);
  const question = tOr("services.ext.confirm." + action.key, label + " " + s.name + "？", { name: s.name });
  const done = tOr("services.ext.done." + action.key, label + " " + s.name, { name: s.name });
  const sup = s.capabilities?.ext[action.name];
  const blocked = sup?.ok ? undefined : sup?.reason || t("services.noCaps");
  const exec = async (params: ExtArgs) => (await run(() => source.ext(s.name, action.op, params), done)) && (onDone(), true);
  return { label, question, done, blocked, exec, variant: action.danger === "high" ? ("danger" as const) : ("secondary" as const) };
}

function PlainAction({ action, service: s, onDone }: { action: ExtAction; service: Service; onDone: () => void }) {
  const x = useExt(action, s, onDone);
  return (
    <ActionButton op={action.op} resource={s.name} icon={ICONS[action.key]} variant={x.variant} blocked={x.blocked} question={x.question} onRun={() => void x.exec({})}>
      {x.label}
    </ActionButton>
  );
}

/** 有参数的动作：对话框里按契约的参数生成表单（ExtForm），确认按钮就是那个 ActionButton；后端拒绝时贴在对话框里 */
function ParamAction({ action, service: s, onDone }: { action: ExtAction; service: Service; onDone: () => void }) {
  const i18n = useI18n();
  const { t } = i18n;
  const x = useExt(action, s, onDone);
  const a = useAvailability(action.op, s.name);
  const source = useServicesSource();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const form = useExtForm(action.params, currentOf(s));
  const [error, setError] = useState<unknown>(null);
  const reason = x.blocked ?? (a.state === "unavailable" ? describeCause(a.cause, i18n) : a.state === "pending" ? t("access.pending") : undefined);
  const options = useParamOptions(s, action.params, open);
  const run = async () => {
    setError(null);
    try {
      await source.ext(s.name, action.op, form.args);
    } catch (err) {
      setError(err);
      return;
    }
    toast({ title: x.done, tone: "success" });
    setOpen(false);
    onDone();
  };
  return (
    <>
      <Button variant={x.variant} icon={ICONS[action.key]} unavailableReason={reason} onClick={() => (form.reset(currentOf(s)), setError(null), setOpen(true))}>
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
              <ActionButton op={action.op} resource={s.name} variant={x.variant} blocked={x.blocked ?? (form.problem ? t("services.ext.param.fix") : undefined)} question={x.question} onRun={() => void run()}>
                {x.label}
              </ActionButton>
            </>
          }
        >
          <div className="flex flex-col gap-4">
            <ExtFields params={action.params} form={form} labelBase={"services.ext.param." + action.key} options={options} />
            {error ? <InlineError error={error} /> : null}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * 声明了 from 的参数的可选值：对话框打开时读一次那个扩展读（capabilities.ext 里它现在能做才读），取到值就用下拉；
 * 读不了、没取到值时没有这一项，表单退回手填（后端照样校验）。
 */
function useParamOptions(s: Service, params: readonly ExtParam[], open: boolean): Readonly<Record<string, readonly string[]>> {
  const source = useServicesSource();
  const [options, setOptions] = useState<Readonly<Record<string, readonly string[]>>>({});
  useEffect(() => {
    if (!open) return;
    const aborter = new AbortController();
    const wanted = params.flatMap((p) => {
      const op = paramSourceOp(s.runtime, p);
      return p.from && op && s.capabilities?.ext[p.from.read]?.ok ? [{ name: p.name, op, from: p.from }] : [];
    });
    void Promise.all(wanted.map(async (w) => [w.name, await source.paramOptions(s.name, w.op, w.from, aborter.signal).catch(() => [])] as const)).then((pairs) => {
      if (!aborter.signal.aborted) setOptions(Object.fromEntries(pairs.filter(([, values]) => values.length > 0)));
    });
    return () => aborter.abort();
  }, [source, s, params, open]);
  return options;
}
