import { queryMatchers, useActionMutation } from "../../api";
import { Cable, Download, Eraser, Hammer, MoreHorizontal, Pause, Play, Power, PowerOff, RefreshCcw, RotateCw, Skull, Square, Trash2, Unplug, Zap } from "lucide-react";
import { useState, type ReactNode } from "react";
import { showBackendText } from "../../i18n/backend-text";
import { useI18n } from "../../i18n/i18n-context";
import { tKey } from "../../i18n/locale";
import { describeCause, useAvailability } from "../../access";
import { Button } from "../../components/base/Button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../components/base/DropdownMenu";
import { ActionButton } from "../../components/composite/ActionButton";
import { ActionConfirmDialog, type PendingMenuAction } from "../../components/composite/ActionConfirmDialog";
import { actionSupport, bootEnabled } from "./model";
import { extActions, type ExtAction } from "./ext";
import { ParamExtDialog } from "./ExtActions";
import type { Action, Service } from "./source";
import { useSources } from "../../app/sources-context";
import { useTargetHostCapability } from "../../app/host-capability";

const ICONS: Record<Action, ReactNode> = {
  start: <Play aria-hidden className="size-3.5" />,
  stop: <Square aria-hidden className="size-3.5" />,
  restart: <RotateCw aria-hidden className="size-3.5" />,
  reload: <RefreshCcw aria-hidden className="size-3.5" />,
  enable: <Power aria-hidden className="size-3.5" />,
  disable: <PowerOff aria-hidden className="size-3.5" />,
};

const EXT_ICONS: Record<string, ReactNode> = {
  "docker.pause": <Pause aria-hidden className="size-3.5" />,
  "docker.unpause": <Play aria-hidden className="size-3.5" />,
  "docker.kill": <Zap aria-hidden className="size-3.5" />,
  "docker.logs.clear": <Eraser aria-hidden className="size-3.5" />,
  "docker.remove": <Trash2 aria-hidden className="size-3.5" />,
  "docker.purge": <Skull aria-hidden className="size-3.5" />,
  "docker.recreate": <RefreshCcw aria-hidden className="size-3.5" />,
  "docker.compose.up": <Play aria-hidden className="size-3.5" />,
  "docker.compose.down": <Square aria-hidden className="size-3.5" />,
  "docker.compose.pull": <Download aria-hidden className="size-3.5" />,
  "docker.compose.rebuild": <Hammer aria-hidden className="size-3.5" />,
  "docker.network.connect": <Cable aria-hidden className="size-3.5" />,
  "docker.network.disconnect": <Unplug aria-hidden className="size-3.5" />,
};

const CONTAINER_KEYS = new Set(["docker.recreate", "docker.network.connect", "docker.network.disconnect"]);
const COMPOSE_KEYS = new Set(["docker.compose.up", "docker.compose.pull", "docker.compose.rebuild"]);
const DANGER_KEYS = new Set(["docker.kill", "docker.logs.clear", "docker.remove", "docker.purge", "docker.compose.down"]);

/**
 * 服务详情页头操作区（状态感知主控胶囊 + 意图分组“更多操作”菜单）：
 * 严格遵循决定 30：所有操作能否执行只读后端 capabilities 与权限快照；
 * 收进菜单的高危与普通写操作继续走 ActionConfirmDialog（标准确认 / 长按确认 / 输入对象名确认），不绕过任何安全保护。
 */
export function ServiceActions({ service: s }: { service: Service }) {
  const { t, tOr } = useI18n();
  const { services: source } = useSources();
  const lifecycle = useActionMutation({
    mutationFn: (a: Action) => source.act(s.name, a),
    success: (_d, a) => tKey(t, "services.done.", a, { name: s.name }),
    invalidate: [queryMatchers.hostServices, queryMatchers.hostDashboardServices],
  });
  const extAction = useActionMutation({
    mutationFn: ({ action }: { action: ExtAction; done: string }) => source.ext(s.name, action.op, {}),
    success: (_d, { done }) => done,
    invalidate: [queryMatchers.hostServices, queryMatchers.hostDashboardServices],
  });
  const [confirming, setConfirming] = useState<PendingMenuAction | null>(null);
  const [paramAction, setParamAction] = useState<ExtAction | null>(null);

  const noCaps = t("services.noCaps");
  const boot = bootEnabled(s);
  const allExt = extActions(s);

  const unpauseExt = allExt.find((a) => a.key === "docker.unpause");
  const pauseExt = allExt.find((a) => a.key === "docker.pause");
  const isPaused = Boolean(unpauseExt && s.capabilities?.ext[unpauseExt.name]?.ok && !(pauseExt && s.capabilities?.ext[pauseExt.name]?.ok));
  const isActive = s.phase === "running" || s.phase === "degraded" || s.phase === "starting";

  const act = async (a: Action) => {
    await lifecycle.run(a);
  };

  const runExt = async (action: ExtAction) => {
    const label = tOr("services.ext." + action.key, action.name);
    const done = tOr("services.ext.done." + action.key, label + " " + s.name, { name: s.name });
    await extAction.run({ action, done });
  };

  // 次级生命周期操作：重载、开机启动（与未露出的基础生命周期互补）
  const lifecycleSecondary: Action[] = [
    "reload",
    ...(boot === true ? (["disable"] as const) : boot === false ? (["enable"] as const) : (["enable", "disable"] as const)),
  ];

  // 运行控制里的扩展项：暂停 / 恢复（已提升到主控胶囊的恢复不再重复）
  const lifecycleExt = allExt.filter((a) => a.key === "docker.pause" || (a.key === "docker.unpause" && !isPaused));
  const containerExt = allExt.filter((a) => CONTAINER_KEYS.has(a.key));
  const composeExt = allExt.filter((a) => COMPOSE_KEYS.has(a.key));
  const dangerExt = allExt.filter(
    (a) =>
      DANGER_KEYS.has(a.key) ||
      (!CONTAINER_KEYS.has(a.key) && !COMPOSE_KEYS.has(a.key) && a.key !== "docker.pause" && a.key !== "docker.unpause" && (a.danger === "high" || a.undo === "final")),
  );
  const placed = new Set([
    ...lifecycleExt.map((a) => a.key),
    ...containerExt.map((a) => a.key),
    ...composeExt.map((a) => a.key),
    ...dangerExt.map((a) => a.key),
    ...(isPaused && unpauseExt ? [unpauseExt.key] : []),
  ]);
  const otherExt = allExt.filter((a) => !placed.has(a.key));

  const hasMore = lifecycleSecondary.length > 0 || lifecycleExt.length > 0 || containerExt.length > 0 || composeExt.length > 0 || otherExt.length > 0 || dangerExt.length > 0;

  return (
    <>
      <div role="group" aria-label={t("services.actions")} className="flex flex-wrap items-center gap-2">
        {/* 状态感知主控胶囊 */}
        <div
          data-testid="service-primary-capsule"
          className="inline-flex items-center gap-1 rounded-lg border border-line-subtle bg-(--card-bg)/75 p-1 shadow-xs backdrop-blur-xs transition-all duration-fast"
        >
          {isPaused && unpauseExt ? (
            <>
              <ExtPrimaryButton action={unpauseExt} service={s} onRun={() => void runExt(unpauseExt)} />
              <LifecyclePrimaryButton action="stop" service={s} noCaps={noCaps} onRun={() => void act("stop")} />
            </>
          ) : isActive ? (
            <>
              <LifecyclePrimaryButton action="restart" service={s} noCaps={noCaps} onRun={() => void act("restart")} />
              <LifecyclePrimaryButton action="stop" service={s} noCaps={noCaps} onRun={() => void act("stop")} />
            </>
          ) : (
            <LifecyclePrimaryButton action="start" service={s} noCaps={noCaps} variant="primary" onRun={() => void act("start")} />
          )}
        </div>

        {/* 意图分组“更多操作”下拉菜单 */}
        {hasMore ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="secondary" icon={<MoreHorizontal aria-hidden className="size-4" />} aria-label={t("services.actions.more")}>
                {t("services.actions.more")}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-56">
              {lifecycleSecondary.length > 0 || lifecycleExt.length > 0 ? (
                <DropdownMenuGroup>
                  <DropdownMenuLabel>{t("services.actions.group.lifecycle")}</DropdownMenuLabel>
                  {lifecycleSecondary.map((a) => (
                    <LifecycleMenuItem
                      key={a}
                      action={a}
                      service={s}
                      noCaps={noCaps}
                      onTrigger={(pending) => (pending ? setConfirming(pending) : void act(a))}
                      onExec={() => void act(a)}
                    />
                  ))}
                  {lifecycleExt.map((a) => (
                    <ExtMenuItem
                      key={a.key}
                      action={a}
                      service={s}
                      onOpenParams={() => setParamAction(a)}
                      onConfirm={(pending) => setConfirming(pending)}
                      onExec={() => void runExt(a)}
                    />
                  ))}
                </DropdownMenuGroup>
              ) : null}

              {containerExt.length > 0 ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>{t("services.actions.group.container")}</DropdownMenuLabel>
                    {containerExt.map((a) => (
                      <ExtMenuItem
                        key={a.key}
                        action={a}
                        service={s}
                        onOpenParams={() => setParamAction(a)}
                        onConfirm={(pending) => setConfirming(pending)}
                        onExec={() => void runExt(a)}
                      />
                    ))}
                  </DropdownMenuGroup>
                </>
              ) : null}

              {composeExt.length > 0 ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>{t("services.actions.group.compose")}</DropdownMenuLabel>
                    {composeExt.map((a) => (
                      <ExtMenuItem
                        key={a.key}
                        action={a}
                        service={s}
                        onOpenParams={() => setParamAction(a)}
                        onConfirm={(pending) => setConfirming(pending)}
                        onExec={() => void runExt(a)}
                      />
                    ))}
                  </DropdownMenuGroup>
                </>
              ) : null}

              {otherExt.length > 0 ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>{t("services.actions.group.runtime")}</DropdownMenuLabel>
                    {otherExt.map((a) => (
                      <ExtMenuItem
                        key={a.key}
                        action={a}
                        service={s}
                        onOpenParams={() => setParamAction(a)}
                        onConfirm={(pending) => setConfirming(pending)}
                        onExec={() => void runExt(a)}
                      />
                    ))}
                  </DropdownMenuGroup>
                </>
              ) : null}

              {dangerExt.length > 0 ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuLabel tone="danger">{t("services.actions.group.danger")}</DropdownMenuLabel>
                    {dangerExt.map((a) => (
                      <ExtMenuItem
                        key={a.key}
                        action={a}
                        service={s}
                        danger
                        onOpenParams={() => setParamAction(a)}
                        onConfirm={(pending) => setConfirming(pending)}
                        onExec={() => void runExt(a)}
                      />
                    ))}
                  </DropdownMenuGroup>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>

      <ActionConfirmDialog action={confirming} onClose={() => setConfirming(null)} />
      {paramAction ? <ParamExtDialog action={paramAction} service={s} onClose={() => setParamAction(null)} /> : null}
    </>
  );
}

function LifecyclePrimaryButton({
  action,
  service: s,
  noCaps,
  variant,
  onRun,
}: {
  action: Action;
  service: Service;
  noCaps: string;
  variant?: "primary" | "secondary";
  onRun: () => void;
}) {
  const { t, text } = useI18n();
  const hostCap = useTargetHostCapability(s.runtime);
  const sup = actionSupport(s, action);
  const blocked = hostCap.reason ?? (sup.ok ? undefined : showBackendText(sup.reason, text, noCaps));
  return (
    <ActionButton
      op={`service.${action}` as const}
      resource={s.name}
      size="sm"
      icon={ICONS[action]}
      variant={variant ?? (action === "start" && sup.ok && !hostCap.blocked ? "primary" : "secondary")}
      blocked={blocked}
      question={tKey(t, "services.confirm.", action, { name: s.name })}
      onRun={onRun}
    >
      {tKey(t, "services.action.", action)}
    </ActionButton>
  );
}

function ExtPrimaryButton({ action, service: s, onRun }: { action: ExtAction; service: Service; onRun: () => void }) {
  const { t, tOr, text } = useI18n();
  const hostCap = useTargetHostCapability(s.runtime);
  const label = tOr("services.ext." + action.key, action.name);
  const question = tOr("services.ext.confirm." + action.key, label + " " + s.name + "？", { name: s.name });
  const sup = s.capabilities?.ext[action.name];
  const blocked = hostCap.reason ?? (sup?.ok ? undefined : showBackendText(sup?.reason, text, t("services.noCaps")));
  return (
    <ActionButton op={action.op} resource={s.name} size="sm" variant="primary" icon={EXT_ICONS[action.key]} blocked={blocked} question={question} onRun={onRun}>
      {label}
    </ActionButton>
  );
}

function LifecycleMenuItem({
  action,
  service: s,
  noCaps,
  onTrigger,
  onExec,
}: {
  action: Action;
  service: Service;
  noCaps: string;
  onTrigger: (pending: PendingMenuAction | null) => void;
  onExec: () => void;
}) {
  const i18n = useI18n();
  const { t, text } = i18n;
  const op = `service.${action}` as const;
  const a = useAvailability(op, s.name);
  const hostCap = useTargetHostCapability(s.runtime);
  const sup = actionSupport(s, action);
  const blocked = hostCap.reason ?? (sup.ok ? undefined : showBackendText(sup.reason, text, noCaps));
  const reason = blocked ?? (a.state === "unavailable" ? describeCause(a.cause, i18n) : a.state === "pending" ? t("access.pending") : undefined);
  const tier = a.state === "available" ? a.confirm : "none";
  const label = tKey(t, "services.action.", action);
  const question = tKey(t, "services.confirm.", action, { name: s.name });

  return (
    <DropdownMenuItem
      icon={ICONS[action]}
      unavailableReason={reason}
      onSelect={() => {
        if (tier === "none") {
          onTrigger(null);
        } else {
          onTrigger({ op, resource: s.name, label, question, onRun: onExec });
        }
      }}
    >
      {label}
    </DropdownMenuItem>
  );
}

function ExtMenuItem({
  action,
  service: s,
  danger,
  onOpenParams,
  onConfirm,
  onExec,
}: {
  action: ExtAction;
  service: Service;
  danger?: boolean;
  onOpenParams: () => void;
  onConfirm: (pending: PendingMenuAction) => void;
  onExec: () => void;
}) {
  const i18n = useI18n();
  const { t, tOr, text } = i18n;
  const a = useAvailability(action.op, s.name);
  const hostCap = useTargetHostCapability(s.runtime);
  const label = tOr("services.ext." + action.key, action.name);
  const question = tOr("services.ext.confirm." + action.key, label + " " + s.name + "？", { name: s.name });
  const sup = s.capabilities?.ext[action.name];
  const blocked = hostCap.reason ?? (sup?.ok ? undefined : showBackendText(sup?.reason, text, t("services.noCaps")));
  const reason = blocked ?? (a.state === "unavailable" ? describeCause(a.cause, i18n) : a.state === "pending" ? t("access.pending") : undefined);
  const tier = a.state === "available" ? a.confirm : "none";
  const isDanger = Boolean(danger || action.danger === "high");

  return (
    <DropdownMenuItem
      icon={EXT_ICONS[action.key]}
      tone={isDanger ? "danger" : "default"}
      unavailableReason={reason}
      onSelect={() => {
        if (action.params.length > 0) {
          onOpenParams();
          return;
        }
        if (tier === "none") {
          onExec();
        } else {
          onConfirm({
            op: action.op,
            resource: s.name,
            label,
            question,
            danger: isDanger,
            onRun: onExec,
          });
        }
      }}
    >
      {label}
    </DropdownMenuItem>
  );
}
