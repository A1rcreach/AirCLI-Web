import { clsx } from "clsx";
import { useI18n } from "../i18n/i18n-context";
import { useSession } from "../access/access-context";

const VERSION = "0.1.0-dev";

function Node({ ok }: { ok: boolean }) {
  return <span aria-hidden className={clsx("size-1.5 rounded-full", ok ? "bg-state-success animate-node-pulse" : "bg-state-danger")} />;
}

/** 状态栏：连接状态、只读模式、当前角色（并集）、版本。固定高度，不滚动。 */
export function StatusBar() {
  const { t } = useI18n();
  const session = useSession();
  return (
    <footer aria-label="status" className="flex h-full items-center gap-4 overflow-hidden border-t border-line-subtle bg-page px-3 font-mono text-[11px] text-fg-tertiary">
      <span className="flex items-center gap-1.5">
        <Node ok={session.connected} />
        {t("status.ctl")} · {session.connected ? t("status.connected") : "—"}
      </span>
      <span className="hidden items-center gap-1.5 narrow:flex">
        <Node ok={session.connected} />
        {t("status.daemon")} · {t("status.connected")}
      </span>
      {session.webReadOnly ? <span className="rounded-xs bg-state-warning-soft px-1.5 text-state-warning">{t("status.readOnly")}</span> : null}
      <span className="ml-auto hidden truncate compact:inline">
        {t("status.roles")}: {session.account} → {session.roles.map((r) => r.name).join(" + ")}
      </span>
      <span>{t("status.version", { version: VERSION })}</span>
    </footer>
  );
}
