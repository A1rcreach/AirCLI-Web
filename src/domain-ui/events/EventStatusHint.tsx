import { RadioTower } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import type { EventStreamStatus } from "../../control";
import { useEventStatus } from "../../events/hooks";

const STATUS_HINT_KEY = {
  live: null,
  connecting: null,
  reconnecting: "events.reconnecting",
  done: "events.ended",
  error: "events.error",
} as const satisfies Record<EventStreamStatus, MessageKey | null>;

/**
 * 实时更新的连接状态提示：断线重连、流结束或连接异常时出现，一行小字，不弹窗、不占位；
 * 正常实时（或初次连接）时不显示。
 */
export function EventStatusHint() {
  const { t } = useI18n();
  const status = useEventStatus();
  const key = STATUS_HINT_KEY[status];
  if (key === null) return null;
  return (
    <span role="status" className="inline-flex items-center gap-1 text-2xs text-fg-tertiary">
      <RadioTower aria-hidden className="size-3" />
      {t(key)}
    </span>
  );
}
