import { useI18n } from "../../i18n/i18n-context";
import { tKey } from "../../i18n/locale";
import { FINDING_KINDS } from "./model";
import { includesLiteral } from "../../primitive/includes-literal";

const RULES = ["R1", "R2", "R3", "R4", "R5", "R6", "R7", "R8", "pending", "group"] as const;

export function useRuleLabel(): (rule: string) => string {
  const { t } = useI18n();
  return (rule) => (includesLiteral(RULES, rule) ? tKey(t, "monitor.rule.", rule) : rule);
}

export function useFindingKindLabel(): (kind: string) => string {
  const { t } = useI18n();
  return (kind) => (includesLiteral(FINDING_KINDS, kind) ? tKey(t, "monitor.kind.", kind) : kind);
}
