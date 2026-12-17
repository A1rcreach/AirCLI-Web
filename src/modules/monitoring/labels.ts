import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import { FINDING_KINDS } from "./model";

/** 认得的判定规则（R1–R8、pending、group）：写进 monitor.rule.<规则> 的文案；别的原样显示 */
const RULES = ["R1", "R2", "R3", "R4", "R5", "R6", "R7", "R8", "pending", "group"];

export function useRuleLabel(): (rule: string) => string {
  const { t } = useI18n();
  return (rule) => (RULES.includes(rule) ? t(("monitor.rule." + rule) as MessageKey) : rule);
}

/** 认得的发现类别的名字；未知类别原样显示 */
export function useFindingKindLabel(): (kind: string) => string {
  const { t } = useI18n();
  return (kind) => ((FINDING_KINDS as readonly string[]).includes(kind) ? t(("monitor.kind." + kind) as MessageKey) : kind);
}
