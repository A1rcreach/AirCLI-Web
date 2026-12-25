import { queryMatchers, useActionMutation } from "../../api";
import { useEffect, useState } from "react";
import { showBackendText } from "../../i18n/backend-text";
import { useI18n } from "../../i18n/i18n-context";
import { Button } from "../../components/base/Button";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { ActionButton } from "../../components/composite/ActionButton";
import { InlineError } from "../../components/composite/InlineError";
import { currentOf, paramSourceOp, type ExtAction, type ExtParam } from "./ext";
import { ExtFields } from "./ExtForm";
import { useExtForm } from "./ext-form";
import type { Service } from "./source";
import { useSources } from "../../app/sources-context";
import { useTargetHostCapability } from "../../app/host-capability";

/** 有参数的运行时扩展对话框：由服务页头“更多操作”菜单按需拉起，确认按钮仍走 ActionButton 与后端确认档位 */
export function ParamExtDialog({ action, service: s, onClose }: { action: ExtAction; service: Service; onClose: () => void }) {
  const { t, tOr, text } = useI18n();
  const { services: source } = useSources();
  const hostCap = useTargetHostCapability(s.runtime);
  const form = useExtForm(action.params, currentOf(s));
  const [error, setError] = useState<unknown>(null);
  const label = tOr("services.ext." + action.key, action.name);
  const question = tOr("services.ext.confirm." + action.key, label + " " + s.name + "？", { name: s.name });
  const done = tOr("services.ext.done." + action.key, label + " " + s.name, { name: s.name });
  const sup = s.capabilities?.ext[action.name];
  const blocked = hostCap.reason ?? (sup?.ok ? undefined : showBackendText(sup?.reason, text, t("services.noCaps")));
  const variant = action.danger === "high" ? ("danger" as const) : ("secondary" as const);
  const options = useParamOptions(s, action.params, true);

  const extWrite = useActionMutation({
    mutationFn: () => source.ext(s.name, action.op, form.args),
    success: () => done,
    errorToast: false,
    invalidate: [queryMatchers.hostServices],
    onSuccess: () => onClose(),
    onError: (err) => setError(err.cause),
  });
  const run = async () => {
    setError(null);
    await extWrite.run();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title={label + " " + s.name}
        description={question}
        width="sm"
        footer={
          <>
            <Button onClick={onClose}>{t("common.cancel")}</Button>
            <ActionButton
              op={action.op}
              resource={s.name}
              variant={variant}
              blocked={blocked ?? (form.problem ? t("services.ext.param.fix") : undefined)}
              question={question}
              onRun={() => void run()}
            >
              {label}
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
  );
}

/**
 * 声明了 from 的参数的可选值：对话框打开时读一次那个扩展读（capabilities.ext 里它现在能做才读），取到值就用下拉；
 * 读不了、没取到值时没有这一项，表单退回手填（后端照样校验）。
 */
function useParamOptions(s: Service, params: readonly ExtParam[], open: boolean): Readonly<Record<string, readonly string[]>> {
  const { services: source } = useSources();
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
