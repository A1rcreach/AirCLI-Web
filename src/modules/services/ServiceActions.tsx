import { Play, Power, PowerOff, RefreshCcw, RotateCw, Square } from "lucide-react";
import type { ReactNode } from "react";
import { clsx } from "clsx";
import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import { ActionButton } from "../../components/composite/ActionButton";
import { useRunAction } from "../../components/composite/run-action";
import { actionSupport, bootEnabled } from "./model";
import type { Action, Service } from "./source";
import { useSources } from "../../app/sources-context";

const ICONS: Record<Action, ReactNode> = {
  start: <Play aria-hidden className="size-3.5" />,
  stop: <Square aria-hidden className="size-3.5" />,
  restart: <RotateCw aria-hidden className="size-3.5" />,
  reload: <RefreshCcw aria-hidden className="size-3.5" />,
  enable: <Power aria-hidden className="size-3.5" />,
  disable: <PowerOff aria-hidden className="size-3.5" />,
};

/**
 * 生命周期按钮：能不能点只看两样后端事实（决定 30，不另做约束层）：
 * 能力描述符（这个服务现在能不能做，不能时后端给原因）与权限快照（你能不能做、确认档位）。
 * 开机启动按 unit 文件状态只显示该做的那一个；状态说不清（static 等）时两个都显示，由能力描述符决定。
 */
export function ServiceActions({ service: s, onDone, strip }: { service: Service; onDone: () => void; /** 窄屏按钮带：不折行，分组线收窄 */ strip?: boolean }) {
  const { t } = useI18n();
  const { services: source } = useSources();
  const run = useRunAction();
  const boot = bootEnabled(s);
  const noCaps = t("services.noCaps");
  const actions: Action[] = ["start", "stop", "restart", "reload", ...(boot === true ? ["disable" as const] : boot === false ? ["enable" as const] : ["enable" as const, "disable" as const])];
  const act = async (a: Action) => {
    if (await run(() => source.act(s.name, a), t(("services.done." + a) as MessageKey, { name: s.name }))) onDone();
  };
  return (
    <div role="group" aria-label={t("services.actions")} className={clsx("flex items-center gap-1.5", strip ? "shrink-0 flex-nowrap" : "flex-wrap")}>
      {actions.map((a, i) => {
        const sup = actionSupport(s, a, noCaps);
        return (
          <span key={a} className={clsx("shrink-0", i === 4 && (strip ? "ml-1 border-l border-line-subtle pl-2.5" : "ml-2 border-l border-line-subtle pl-3.5"))}>
            <ActionButton
              op={`service.${a}` as const}
              resource={s.name}
              icon={ICONS[a]}
              variant={a === "start" && sup.ok ? "primary" : "secondary"}
              blocked={sup.ok ? undefined : sup.reason || noCaps}
              question={t(("services.confirm." + a) as MessageKey, { name: s.name })}
              onRun={() => void act(a)}
            >
              {t(("services.action." + a) as MessageKey)}
            </ActionButton>
          </span>
        );
      })}
    </div>
  );
}
