import { clsx } from "clsx";
import { useI18n } from "../i18n/i18n-context";
import { useAccessState } from "../access";

const VERSION = "0.1.0-dev";

function Node({ ok }: { ok: boolean }) {
  return <span aria-hidden className={clsx("size-1.5 rounded-full", ok ? "bg-state-success animate-node-pulse" : "bg-state-danger")} />;
}

/** 状态栏：连接状态、只读模式、当前角色（并集）、版本。固定高度，不滚动。 */
export function StatusBar() {
  const { t } = useI18n();
  const { snapshot, online } = useAccessState();
  return (
    <footer aria-label="status" className="flex h-full items-center gap-4 overflow-hidden border-t border-line-subtle px-3 pb-[env(safe-area-inset-bottom)] font-mono text-2xs text-fg-tertiary narrow:border-t-0 narrow:pb-0">
      <span className="flex items-center gap-1.5">
        <Node ok={online} />
        {t("status.control")} · {online ? t("status.connected") : "—"}
      </span>
      <span className="hidden items-center gap-1.5 narrow:flex">
        <Node ok={online} />
        {t("status.agent")} · {t("status.connected")}
      </span>
      {snapshot?.webReadOnly ? <span className="rounded-xs bg-state-warning-soft px-1.5 text-state-warning">{t("status.readOnly")}</span> : null}
      <span className="ml-auto hidden truncate compact:inline">
        {t("status.roles")}: {snapshot ? snapshot.account + " → " + snapshot.roles.join(" + ") : "—"}
      </span>
      <span>{t("status.version", { version: VERSION })}</span>
    </footer>
  );
}
