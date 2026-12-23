import { useI18n } from "../../i18n/i18n-context";
import { tKey } from "../../i18n/locale";
import type { Phase } from "./source";

export { useBytes } from "../../components/composite/runtime-ext";

export function usePhaseLabel(): (phase: Phase) => string {
  const { t } = useI18n();
  return (phase) => tKey(t, "services.phase.", phase);
}

export function useOriginLabel(): (origin: string) => string {
  const { t } = useI18n();
  return (origin) => (origin === "managed" || origin === "adopted" || origin === "registered" ? tKey(t, "services.origin.", origin) : origin);
}
