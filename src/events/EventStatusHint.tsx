import { RadioTower } from "lucide-react";
import { useI18n } from "../i18n/i18n-context";
import { useEventStatus } from "./hooks";

/**
 * 实时更新的连接状态提示：只有断了、在重连时才出现，一行小字，不弹窗、不占位；连着（或第一次还在连）时什么都不显示。
 * 断线期间页面照常按轮询刷新，所以这里只是告知“现在不是实时的”。
 */
export function EventStatusHint() {
  const { t } = useI18n();
  if (useEventStatus() !== "reconnecting") return null;
  return (
    <span role="status" className="inline-flex items-center gap-1 text-2xs text-fg-tertiary">
      <RadioTower aria-hidden className="size-3" />
      {t("events.reconnecting")}
    </span>
  );
}
