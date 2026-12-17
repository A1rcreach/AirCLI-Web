import { Badge, type BadgeTone } from "../../components/base/Badge";
import { useI18n } from "../../i18n/i18n-context";
import type { RequestResult } from "./model";

const RESULT_TONE: Record<RequestResult, BadgeTone> = { denied: "danger", ok: "success", "dry-run": "info", failed: "warning", pending: "neutral" };

export function ResultBadge({ result }: { result: RequestResult }) {
  const { t } = useI18n();
  return (
    <Badge tone={RESULT_TONE[result]} dot>
      {t(("audit.result." + result) as "audit.result.ok")}
    </Badge>
  );
}

/** 后端的系统主体（system:<任务>）：自动发现、调和、证书续期、秘密轮换；其他 system: 主体统称系统任务 */
const SYSTEM_PRINCIPALS = ["discovery", "reconcile", "cert-renew", "secret-rotation"] as const;

/** 审计里的账号：系统主体写成友好的名字（原始主体在悬停与读屏里），普通账号原样 */
export function AccountLabel({ account }: { account: string }) {
  const { t } = useI18n();
  if (!account) return <>—</>;
  if (!account.startsWith("system:")) return <>{account}</>;
  const task = account.slice("system:".length);
  const known = SYSTEM_PRINCIPALS.find((p) => p === task);
  return (
    <span className="inline-flex items-center gap-1.5" title={account}>
      <Badge tone="neutral">{known ? t(`audit.principal.${known}`) : t("audit.principal.system")}</Badge>
      <span className="font-mono text-2xs text-fg-tertiary">{account}</span>
    </span>
  );
}
