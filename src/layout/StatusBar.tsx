import { clsx } from "clsx";
import { useQuery } from "@tanstack/react-query";
import { useI18n } from "../i18n/i18n-context";
import type { MessageKey } from "../i18n/locale";
import { useAccessState } from "../access";
import { queryKeys, useAppClient } from "../api";
import { useEventStatus, type EventStreamStatus } from "../events";
import { useNodeScope } from "../node-scope";
import { LOCAL_HOST_ID } from "../primitive/local-host";
import { fingerprint } from "../contract/catalog/fingerprint";
import type { NodeInfo } from "../contract/contract";

const EVENT_STATUS_DISPLAY = {
  live: { ok: true, warn: false, labelKey: "status.live" },
  connecting: { ok: false, warn: true, labelKey: "status.connecting" },
  reconnecting: { ok: false, warn: false, labelKey: "status.reconnecting" },
  done: { ok: false, warn: true, labelKey: "status.ended" },
  error: { ok: false, warn: false, labelKey: "status.error" },
} as const satisfies Record<EventStreamStatus, { ok: boolean; warn: boolean; labelKey: MessageKey }>;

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
  const client = useAppClient();
  const eventStatus = useEventStatus();
  const eventDisplay = EVENT_STATUS_DISPLAY[eventStatus];
  const { nodeId, label, isRemote } = useNodeScope();
  const canListNodes = Boolean(snapshot?.ops.get("node.list")?.allow);
  const { data: directoryNodes = [] } = useQuery<NodeInfo[]>({
    queryKey: queryKeys.hub.fleet.directory,
    queryFn: async () => (await client.call("node.list")).nodes ?? [],
    enabled: canListNodes,
    staleTime: 30_000,
  });
  const localHostName =
    directoryNodes.find((n) => n.id === LOCAL_HOST_ID || n.labels?.role === "hub")?.name ||
    t("shell.host.localHost");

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
        <PulseDot ok={eventDisplay.ok} warn={eventDisplay.warn} />
        {t("status.events")} · {t(eventDisplay.labelKey)}
      </span>
      <span className={clsx("hidden items-center gap-1.5 narrow:flex", isRemote && "text-accent-fg")}>
        {t("status.target")}: {isRemote ? (label || nodeId) : localHostName}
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
