import { Badge, type BadgeTone } from "../../components/base/Badge";
import { useI18n } from "../../i18n/i18n-context";
import { entryOf, type RequestResult } from "./model";

const RESULT_TONE: Record<RequestResult, BadgeTone> = { denied: "danger", ok: "success", "dry-run": "info", failed: "warning", pending: "neutral" };

export function ResultBadge({ result }: { result: RequestResult }) {
  const { t } = useI18n();
  return (
    <Badge tone={RESULT_TONE[result]} dot>
      {t(("audit.result." + result) as "audit.result.ok")}
    </Badge>
  );
}

/** 入口：已知的给中文名，插件带插件 ID，其余显示原值 */
export function EntryLabel({ via }: { via: string }) {
  const { t } = useI18n();
  const e = entryOf(via);
  const name = t(("audit.entry." + e) as "audit.entry.web");
  if (e === "plugin") return <span title={via}>{name + " " + via.slice("web:plugin:".length)}</span>;
  if (e === "other") return <span className="font-mono text-xs">{via}</span>;
  return <span>{name}</span>;
}
