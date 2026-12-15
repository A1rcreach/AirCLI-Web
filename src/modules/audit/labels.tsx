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
