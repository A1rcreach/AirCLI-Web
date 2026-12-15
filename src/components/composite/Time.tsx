import { useI18n } from "../../i18n/i18n-context";

/** 列表里的一个时间：按 ui.time_relative 显示“3 分钟前”或精确时间；相对时悬停显示精确时间。now 由页面的 useNow 给，详情里要精确值时直接用 format.dateTime。 */
export function Time({ ts, now, seconds = false, className }: { ts: number; now: number; seconds?: boolean; className?: string }) {
  const { format } = useI18n();
  const exact = format.dateTime(ts, { seconds });
  return (
    <time dateTime={new Date(ts * 1000).toISOString()} title={format.prefs.relative ? exact : undefined} className={className}>
      {format.prefs.relative ? format.relative(ts, now) : exact}
    </time>
  );
}
