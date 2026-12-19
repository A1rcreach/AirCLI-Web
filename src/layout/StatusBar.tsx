import { clsx } from "clsx";
import { useI18n } from "../i18n/i18n-context";
import { useAccessState } from "../access";
import { useEventStatus } from "../events";
import { useNodeScope } from "../node-scope";
import { fingerprint } from "../contract/contract";

function PulseDot({ ok, warn }: { ok: boolean; warn?: boolean }) {
  return (
    <span
      aria-hidden
      className={clsx(
        "size-1.5 rounded-full",
        ok ? "bg-state-success animate-node-pulse" : warn ? "bg-state-warning" : "bg-state-danger",
      )}
    />
  );
}

/** 底部精密状态栏：真实连接态、实时事件流脉搏、当前目标主机、只读标志与契约短指纹。 */
export function StatusBar() {
  const { t } = useI18n();
  const { snapshot, online } = useAccessState();
  const eventStatus = useEventStatus();
  const { nodeId, label, isRemote } = useNodeScope();

  return (
    <footer
      aria-label="status"
      data-surface="chrome"
      data-part="statusbar"
      className="flex h-full items-center gap-4 overflow-hidden border-t border-line-subtle px-3 pb-[env(safe-area-inset-bottom)] font-mono text-2xs text-fg-tertiary narrow:border-t-0 narrow:pb-0"
    >
      <span className="flex items-center gap-1.5">
        <PulseDot ok={online} />
        {t("status.control")} · {online ? t("status.connected") : t("shell.host.offline")}
      </span>
      <span className="hidden items-center gap-1.5 narrow:flex">
        <PulseDot ok={eventStatus === "live"} warn={eventStatus === "connecting"} />
        {t("status.events")} · {eventStatus === "live" ? t("status.live") : eventStatus === "connecting" ? t("status.connecting") : t("status.reconnecting")}
      </span>
      <span className={clsx("hidden items-center gap-1.5 narrow:flex", isRemote && "text-accent-fg")}>
        {t("status.target")}: {isRemote ? (label || nodeId) : t("shell.host.local")}
      </span>
      {snapshot?.webReadOnly ? (
        <span className="rounded-xs bg-state-warning-soft px-1.5 text-state-warning">{t("status.readOnly")}</span>
      ) : null}
      <span className="ml-auto hidden truncate compact:inline">
        {snapshot ? `${snapshot.account} (${snapshot.roles.join(", ")})` : "—"}
      </span>
      <span className="hidden text-fg-disabled wide:inline" title={fingerprint}>
        #{fingerprint.slice(0, 8)}
      </span>
    </footer>
  );
}
