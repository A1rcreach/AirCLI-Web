import { Badge } from "../../components/base/Badge";
import { useI18n } from "../../i18n/i18n-context";
import { jobPhaseTone, targetPhaseTone } from "./model";

export function JobPhaseBadge({ phase }: { phase: string }) {
  const { t } = useI18n();
  const key = ("nodes.job." + phase) as "nodes.job.pending";
  const label = t(key);
  return (
    <Badge tone={jobPhaseTone(phase)} dot>
      {label === key ? phase : label}
    </Badge>
  );
}

export function TargetPhaseBadge({ phase }: { phase: string }) {
  const { t } = useI18n();
  const key = ("nodes.target." + phase) as "nodes.target.pending";
  const label = t(key);
  return (
    <Badge tone={targetPhaseTone(phase)} dot>
      {label === key ? phase : label}
    </Badge>
  );
}
