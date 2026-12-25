import { useState, type ReactNode } from "react";
import { Boxes, Database, Layers, MoreHorizontal, Network, Trash2 } from "lucide-react";
import { showBackendText } from "../../i18n/backend-text";
import { useI18n } from "../../i18n/i18n-context";
import { AdminOnly } from "../../access/ui";
import { describeCause, useAdminVisible, useAvailability } from "../../access";
import { Button } from "../../components/base/Button";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { useToast } from "../../components/base/toast-context";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "../../components/base/DropdownMenu";
import { ActionButton } from "../../components/composite/ActionButton";
import { ActionConfirmDialog, type PendingMenuAction } from "../../components/composite/ActionConfirmDialog";
import { InlineError } from "../../components/composite/InlineError";
import { queryMatchers, useActionMutation } from "../../api";
import { useSources } from "../../app/sources-context";
import { useTargetHostCapability } from "../../app/host-capability";
import type { ExtAction } from "../../components/composite/runtime-ext";
import { ExtFields, useExtForm } from "../../components/composite/runtime-ext";
import { unsupportedReason } from "./model";
import type { RuntimeStatus } from "./source";

const GROUP_ICON: Record<string, ReactNode> = {
  image: <Layers aria-hidden className="size-4" />,
  network: <Network aria-hidden className="size-4" />,
  volume: <Database aria-hidden className="size-4" />,
};

export function RuntimeExtGroupCard({ group, actions, status }: { group: string; actions: readonly ExtAction[]; status: RuntimeStatus }) {
  const { t, tOr, text } = useI18n();
  const { runtimes: source } = useSources();
  const execPlain = useActionMutation({
    mutationFn: ({ action }: { action: ExtAction; done: string }) => source.ext(action.op, {}),
    success: (_d, { done }) => done,
    invalidate: [queryMatchers.hostRuntimes],
  });
  const [confirming, setConfirming] = useState<PendingMenuAction | null>(null);
  const [paramAction, setParamAction] = useState<ExtAction | null>(null);

  const primaryActions = actions.filter((a) => a.danger !== "high" && a.undo !== "final");
  const dangerActions = actions.filter((a) => a.danger === "high" || a.undo === "final");

  return (
    <>
      <section aria-label={tOr("runtimes.group." + group, group)} data-surface="panel" data-panel-tone="glass" className="flex flex-col gap-3 rounded-lg p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-medium text-fg">
            <span className="grid size-7 place-items-center rounded-md bg-accent-soft text-accent-fg">{GROUP_ICON[group] ?? <Boxes aria-hidden className="size-4" />}</span>
            {tOr("runtimes.group." + group, group)}
          </h3>
          {dangerActions.length > 0 ? (
            <ExtGroupDangerMenu
              groupLabel={tOr("runtimes.group." + group, group)}
              actions={dangerActions}
              status={status}
              onOpenParams={setParamAction}
              onConfirm={setConfirming}
              onExecPlain={(action, done) => void execPlain.run({ action, done })}
            />
          ) : null}
        </div>
        <p className="text-xs text-fg-tertiary">{tOr("runtimes.group." + group + ".desc", "")}</p>
        <div className="mt-auto flex flex-wrap gap-1.5">
          {primaryActions.map((a) => {
            const button = <RuntimeExtAction key={a.key} action={a} blocked={showBackendText(unsupportedReason(status, a.name), text) || undefined} />;
            return a.danger === "high" ? (
              <AdminOnly key={a.key} op={a.op}>
                {button}
              </AdminOnly>
            ) : (
              button
            );
          })}
        </div>
        {dangerActions.length > 0 ? <p className="text-2xs text-fg-tertiary">{t("runtimes.ext.final")}</p> : null}
      </section>
      <ActionConfirmDialog action={confirming} onClose={() => setConfirming(null)} />
      {paramAction ? (
        <RuntimeExtParamDialog action={paramAction} blocked={showBackendText(unsupportedReason(status, paramAction.name), text) || undefined} onClose={() => setParamAction(null)} />
      ) : null}
    </>
  );
}

function ExtGroupDangerMenu({
  groupLabel,
  actions,
  status,
  onOpenParams,
  onConfirm,
  onExecPlain,
}: {
  groupLabel: string;
  actions: readonly ExtAction[];
  status: RuntimeStatus;
  onOpenParams: (action: ExtAction) => void;
  onConfirm: (pending: PendingMenuAction) => void;
  onExecPlain: (action: ExtAction, done: string) => void;
}) {
  const { t, text } = useI18n();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant="ghost" aria-label={`${groupLabel} · ${t("runtimes.ext.more")}`} icon={<MoreHorizontal aria-hidden className="size-4" />} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48">
        <DropdownMenuGroup>
          <DropdownMenuLabel tone="danger">{t("runtimes.ext.dangerGroup")}</DropdownMenuLabel>
          {actions.map((a) => (
            <RuntimeExtMenuItem
              key={a.key}
              action={a}
              blocked={showBackendText(unsupportedReason(status, a.name), text) || undefined}
              onOpenParams={() => onOpenParams(a)}
              onConfirm={onConfirm}
              onExecPlain={(done) => onExecPlain(a, done)}
            />
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function RuntimeExtMenuItem({
  action,
  blocked: propBlocked,
  onOpenParams,
  onConfirm,
  onExecPlain,
}: {
  action: ExtAction;
  blocked?: string;
  onOpenParams: () => void;
  onConfirm: (pending: PendingMenuAction) => void;
  onExecPlain: (done: string) => void;
}) {
  const i18n = useI18n();
  const { t, tOr } = i18n;
  const adminVisible = useAdminVisible(action.op);
  const a = useAvailability(action.op);
  const hostCap = useTargetHostCapability(action.key.split(".")[0]);
  const blocked = hostCap.reason ?? propBlocked;
  if (action.danger === "high" && !adminVisible) return null;
  const label = tOr("runtimes.ext." + action.key, action.name);
  const question = tOr("runtimes.ext.confirm." + action.key, label + "？", { name: "" });
  const done = tOr("runtimes.ext.done." + action.key, label, { name: "" });
  const reason = blocked ?? (a.state === "unavailable" ? describeCause(a.cause, i18n) : a.state === "pending" ? t("access.pending") : undefined);
  const tier = a.state === "available" ? a.confirm : "none";

  return (
    <DropdownMenuItem
      icon={<Trash2 aria-hidden className="size-3.5" />}
      tone="danger"
      unavailableReason={reason}
      onSelect={() => {
        if (action.params.length > 0) {
          onOpenParams();
          return;
        }
        if (tier === "none") {
          onExecPlain(done);
        } else {
          onConfirm({
            op: action.op,
            label,
            question,
            danger: true,
            onRun: () => onExecPlain(done),
          });
        }
      }}
    >
      {label}
    </DropdownMenuItem>
  );
}

function RuntimeExtParamDialog({ action, blocked: propBlocked, onClose }: { action: ExtAction; blocked?: string; onClose: () => void }) {
  const { t, tOr } = useI18n();
  const hostCap = useTargetHostCapability(action.key.split(".")[0]);
  const blocked = hostCap.reason ?? propBlocked;
  const { runtimes: source } = useSources();
  const toast = useToast();
  const form = useExtForm(action.params);
  const [error, setError] = useState<unknown>(null);
  const label = tOr("runtimes.ext." + action.key, action.name);
  const subjectParam = action.params.find((p) => p.required)?.name;
  const subject = subjectParam ? String(form.args[subjectParam] ?? "") : undefined;
  const question = tOr("runtimes.ext.confirm." + action.key, label + "？", { name: subject ?? "" });
  const done = tOr("runtimes.ext.done." + action.key, label, { name: subject ?? "" });
  const variant = action.danger === "high" ? ("danger" as const) : ("secondary" as const);

  const submit = async () => {
    setError(null);
    try {
      await source.ext(action.op, form.args);
    } catch (err) {
      setError(err);
      return;
    }
    toast({ title: done, tone: "success" });
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title={label}
        description={tOr("runtimes.ext.desc." + action.key, "")}
        width="sm"
        footer={
          <>
            <Button onClick={onClose}>{t("common.cancel")}</Button>
            <ActionButton
              op={action.op}
              subject={subject}
              variant={variant}
              blocked={blocked ?? (form.problem ? t("services.ext.param.fix") : undefined)}
              question={question}
              onRun={() => void submit()}
            >
              {label}
            </ActionButton>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <ExtFields params={action.params} form={form} labelBase={"runtimes.ext.param." + action.key} />
          {error ? <InlineError error={error} /> : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * 一个运行时扩展写：没有参数的按确认档位点一下就做（image.prune）；有参数的先在对话框里按契约填，确认按钮就是 ActionButton。
 * 输入确认（ui.confirm_method = type）时要输入的是对象名（第一个必填参数的值，例如镜像名）。
 */
function RuntimeExtAction({ action, blocked: propBlocked }: { action: ExtAction; blocked?: string }) {
  const i18n = useI18n();
  const hostCap = useTargetHostCapability(action.key.split(".")[0]);
  const blocked = hostCap.reason ?? propBlocked;
  const { t, tOr } = i18n;
  const { runtimes: source } = useSources();

  const a = useAvailability(action.op);
  const form = useExtForm(action.params);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const label = tOr("runtimes.ext." + action.key, action.name);
  const subjectParam = action.params.find((p) => p.required)?.name;
  const subject = subjectParam ? String(form.args[subjectParam] ?? "") : undefined;
  const question = tOr("runtimes.ext.confirm." + action.key, label + "？", { name: subject ?? "" });
  const done = tOr("runtimes.ext.done." + action.key, label, { name: subject ?? "" });
  const execPlain = useActionMutation({
    mutationFn: () => source.ext(action.op, {}),
    success: () => done,
    invalidate: [queryMatchers.hostRuntimes],
  });  const submitExt = useActionMutation({
    mutationFn: () => source.ext(action.op, form.args),
    success: () => done,
    errorToast: false,
    invalidate: [queryMatchers.hostRuntimes],
    onSuccess: () => setOpen(false),
    onError: (err) => setError(err.cause),
  });
  const variant = action.danger === "high" ? ("danger" as const) : ("secondary" as const);
  if (!action.params.length) {
    return (
      <ActionButton op={action.op} variant={variant} blocked={blocked} question={question} onRun={() => void execPlain.run()}>
        {label}
      </ActionButton>
    );
  }
  const reason = blocked ?? (a.state === "unavailable" ? describeCause(a.cause, i18n) : a.state === "pending" ? t("access.pending") : undefined);

  const submit = async () => {
    setError(null);
    await submitExt.run();
  };
  return (
    <>
      <Button variant={variant} unavailableReason={reason} onClick={() => (form.reset(), setError(null), setOpen(true))}>
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title={label}
          description={tOr("runtimes.ext.desc." + action.key, "")}
          width="sm"
          footer={
            <>
              <Button onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
              <ActionButton op={action.op} subject={subject} variant={variant} blocked={blocked ?? (form.problem ? t("services.ext.param.fix") : undefined)} question={question} onRun={() => void submit()}>
                {label}
              </ActionButton>
            </>
          }
        >
          <div className="flex flex-col gap-4">
            <ExtFields params={action.params} form={form} labelBase={"runtimes.ext.param." + action.key} />
            {error ? <InlineError error={error} /> : null}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
