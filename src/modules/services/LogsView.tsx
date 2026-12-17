import { useLayoutEffect, useMemo, useRef, useState, type UIEvent } from "react";
import { clsx } from "clsx";
import { ArrowDown, Check, Pause, Play, RotateCw, Scissors } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import { Button } from "../../components/base/Button";
import { ErrorCallout } from "../../components/composite/ErrorCallout";
import { SearchInput } from "../../components/composite/SearchInput";
import { ImmersiveFrame, ImmersiveToggle } from "../../components/composite/ImmersiveFrame";
import { useSetSetting, useSettingValue } from "../../settings";
import { LOG_MAX_LINES, LOG_RANGES, logMatcher, readSupport, type LogRange } from "./model";
import type { LogLine } from "./source";
import { useServiceDetail } from "./service-detail-context";
import { memberHue, splitMember } from "./model";
import { useServicesSource } from "./services-source-context";
import { useLogStream } from "./use-streams";

const TAILS = ["100", "500", "1000", "2000"] as const;

/** 日志里常见的级别词：只给行染色，不做过滤 */
function levelOf(text: string): "error" | "warn" | null {
  if (/\b(error|err|fatal|panic|failed|failure|crit(ical)?)\b/i.test(text)) return "error";
  if (/\b(warn(ing)?)\b/i.test(text)) return "warn";
  return null;
}

/**
 * 日志标签页：工具条固定，日志区独立滚动、等宽。
 * 第一页是最后 N 行（service.logs_tail）或某个时间之后；跟随时每秒带游标读新行。
 * 滚到上面时不再自动贴底，底部浮出“回到最新（N 条新）”；结果被行数或字节上限截断时写明。
 */
export function LogsView({ since }: { since?: number }) {
  const { t, locale } = useI18n();
  const source = useServicesSource();
  const { detail } = useServiceDetail();
  const s = detail.info;
  const noCaps = t("services.noCaps");
  const canRead = readSupport(s, "logs", noCaps);
  const canFollow = readSupport(s, "logs.follow", noCaps);
  const tail = Number(useSettingValue<string>("service.logs_tail", "500")) || 500;
  const stamps = useSettingValue<boolean>("service.logs_timestamps", true);
  const wrap = useSettingValue<boolean>("service.logs_wrap", false);
  const setSetting = useSetSetting();
  const [span, setSpan] = useState<{ range: LogRange | null; since: number } | null>(since ? { range: null, since } : null);
  const range = span?.range ?? null;
  const [follow, setFollow] = useState(true);
  const [pattern, setPattern] = useState("");
  const [immersive, setImmersive] = useState(false);
  const query = useMemo(() => (span ? { since: span.since } : { tail }), [span, tail]);
  const following = follow && canFollow.ok;
  const logs = useLogStream(source, s.name, query, following && canRead.ok);
  const match = logMatcher(pattern);
  const shown = match ? logs.lines.filter((l) => match(l.text)) : logs.lines;
  // compose 项目的合并日志：每行前缀是成员容器名（"<容器> | "），按成员着色
  const members = s.compose ? s.compose.members.map((m) => m.name) : null;

  const box = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState(true);
  const [seen, setSeen] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (el && pinned) el.scrollTop = el.scrollHeight;
  }, [shown.length, pinned]);
  const onScroll = (e: UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 24;
    if (atBottom !== pinned) {
      setPinned(atBottom);
      setSeen(logs.arrived);
    }
  };
  const fresh = pinned ? 0 : logs.arrived - seen;
  const toLatest = () => {
    setPinned(true);
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
  };

  const time = useMemo(() => new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, fractionalSecondDigits: 3 }), [locale]);
  const fmt = (l: LogLine) => time.format(new Date(Math.floor(l.at / 1000)));

  if (!canRead.ok) {
    return <p className="p-6 text-sm text-fg-tertiary">{canRead.reason}</p>;
  }
  return (
    <ImmersiveFrame on={immersive} onExit={() => setImmersive(false)} label={t("services.logs.region")}>
      <div role="toolbar" aria-label={t("services.logs.toolbar")} className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-line-subtle px-4 py-2 narrow:px-6 narrow:py-2.5">
        {/* 窄屏：范围是一条可滑动的分段（不再把“最后 500 行”折成竖排），搜索独占一行，开关与跟随收在第三行 */}
        <div role="group" aria-label={t("services.logs.window")} className="w-full scroll-strip rounded-md border border-line-subtle bg-surface p-0.5 narrow:inline-flex narrow:w-auto narrow:pr-0.5 narrow:[mask-image:none]">
          {TAILS.map((n) => (
            <Seg key={n} on={!span && String(tail) === n} onClick={() => {
              setSpan(null);
              void setSetting("service.logs_tail", n);
            }}>
              {t("services.logs.tail", { n })}
            </Seg>
          ))}
          <span aria-hidden className="mx-0.5 my-1 w-px self-stretch bg-line-subtle" />
          {LOG_RANGES.map(([r, secs]) => (
            <Seg key={r} on={range === r} onClick={() => setSpan({ range: r, since: Math.floor(Date.now() / 1000) - secs })}>
              {t(("services.logs.range." + r) as MessageKey)}
            </Seg>
          ))}
        </div>
        <div className="min-w-0 flex-1 narrow:w-60 narrow:flex-none">
          <SearchInput mono label={t("services.logs.search")} clearLabel={t("services.search.clear")} placeholder={t("services.logs.searchPlaceholder")} value={pattern} onChange={setPattern} />
        </div>
        <div className="flex w-full items-center gap-2 narrow:ml-auto narrow:w-auto">
          <Toggle label={t("services.logs.timestamps")} checked={stamps} onChange={(v) => void setSetting("service.logs_timestamps", v)} />
          <Toggle label={t("services.logs.wrap")} checked={wrap} onChange={(v) => void setSetting("service.logs_wrap", v)} />
          <Button
            size="sm"
            variant={following ? "primary" : "secondary"}
            icon={following ? <Pause aria-hidden className="size-3.5" /> : <Play aria-hidden className="size-3.5" />}
            unavailableReason={canFollow.ok ? undefined : canFollow.reason}
            aria-pressed={following}
            onClick={() => setFollow((f) => !f)}
          >
            {following ? t("services.logs.following") : t("services.logs.follow")}
          </Button>
          <span className="ml-auto flex items-center narrow:ml-0">
            <Button size="sm" variant="ghost" aria-label={t("common.refresh")} icon={<RotateCw aria-hidden className="size-3.5" />} onClick={logs.reload} />
            <ImmersiveToggle on={immersive} onChange={setImmersive} enterLabel={t("services.logs.immersive")} exitLabel={t("services.logs.immersiveExit")} />
          </span>
        </div>
      </div>
      {logs.cut ? (
        <p role="status" className="flex shrink-0 items-center gap-2 border-b border-line-subtle bg-state-info-soft px-4 py-1.5 narrow:px-6 text-xs text-state-info">
          <Scissors aria-hidden className="size-3.5" />
          {t("services.logs.cut", { n: LOG_MAX_LINES })}
        </p>
      ) : null}
      {logs.error && logs.lines.length === 0 ? (
        <div className="p-6">
          <ErrorCallout error={logs.error} onRetry={logs.reload} />
        </div>
      ) : (
        <div className="relative flex min-h-0 flex-1 flex-col bg-inset">
          <div
            ref={box}
            role="log"
            aria-label={t("services.logs.region")}
            aria-live="off"
            tabIndex={0}
            onScroll={onScroll}
            data-scroll-region=""
            className={clsx("min-h-0 flex-1 overflow-auto overscroll-contain py-2 font-mono text-xs leading-5 [scrollbar-gutter:stable] focus-visible:shadow-[inset_0_0_0_2px_var(--color-focus)]")}
          >
            {logs.loading ? (
              <p className="px-4 py-4 text-fg-tertiary narrow:px-6">{t("common.loading")}</p>
            ) : shown.length === 0 ? (
              <p className="px-4 py-4 text-fg-tertiary narrow:px-6">{pattern ? t("services.logs.noMatch") : t("services.logs.empty")}</p>
            ) : (
              shown.map((l, i) => {
                const level = levelOf(l.text);
                return (
                  <div
                    key={l.at + ":" + i}
                    className={clsx(
                      "flex gap-3 border-l-2 px-3 hover:bg-hover narrow:gap-4 narrow:px-6",
                      level === "error" ? "border-state-danger bg-state-danger-soft/40 text-state-danger" : level === "warn" ? "border-state-warning text-state-warning" : "border-transparent text-fg-secondary",
                    )}
                  >
                    {stamps ? <span className="shrink-0 select-none text-fg-tertiary tabular-nums">{fmt(l)}</span> : null}
                    {members ? <MemberLine text={l.text} members={members} wrap={wrap} pattern={pattern && match ? pattern : ""} /> : <span className={clsx("min-w-0", wrap ? "whitespace-pre-wrap break-all" : "whitespace-pre")}>{pattern && match ? <Highlight text={l.text} pattern={pattern} /> : l.text}</span>}
                  </div>
                );
              })
            )}
            {following && pinned && !logs.loading ? (
              <div className="flex items-center gap-2 px-3 pt-1 text-fg-tertiary narrow:px-6" aria-hidden>
                <span className="size-1.5 animate-node-pulse rounded-full bg-accent" />
                <span className="text-2xs">{t("services.logs.live")}</span>
              </div>
            ) : null}
          </div>
          {!pinned ? (
            <button
              type="button"
              onClick={toLatest}
              className="absolute bottom-4 left-1/2 inline-flex -translate-x-1/2 animate-pop-in items-center gap-1.5 rounded-full border border-line bg-overlay px-3 py-1.5 text-xs font-medium text-fg shadow-floating hover:border-accent"
            >
              <ArrowDown aria-hidden className="size-3.5 text-accent-fg" />
              {fresh > 0 ? t("services.logs.latestNew", { n: fresh }) : t("services.logs.latest")}
            </button>
          ) : null}
        </div>
      )}
    </ImmersiveFrame>
  );
}

function Seg({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={clsx("whitespace-nowrap rounded-sm px-2 py-1 text-xs transition-colors duration-fast narrow:py-0.5", on ? "bg-selected font-medium text-fg shadow-[inset_0_0_0_1px_var(--color-border-default)]" : "text-fg-tertiary hover:bg-hover hover:text-fg")}>
      {children}
    </button>
  );
}

/** 工具条里的开关：小药丸按钮，按下时带勾 */
function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      onClick={() => onChange(!checked)}
      className={clsx(
        "inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-xs transition-colors duration-fast",
        checked ? "border-accent/50 bg-accent-soft text-accent-fg" : "border-line-subtle text-fg-tertiary hover:border-line hover:text-fg-secondary",
      )}
    >
      <Check aria-hidden className={clsx("size-3", !checked && "opacity-0")} />
      {label}
    </button>
  );
}

/** 把搜索命中的片段标亮（正则写错时按普通文字找） */
function Highlight({ text, pattern }: { text: string; pattern: string }) {
  let re: RegExp;
  try {
    re = new RegExp(pattern, "gi");
  } catch {
    re = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
  }
  const parts: { s: string; hit: boolean }[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m[0] === "") break;
    const at = m.index ?? 0;
    if (at > last) parts.push({ s: text.slice(last, at), hit: false });
    parts.push({ s: m[0], hit: true });
    last = at + m[0].length;
  }
  if (last < text.length) parts.push({ s: text.slice(last), hit: false });
  return (
    <>
      {parts.map((p, i) =>
        p.hit ? (
          <mark key={i} className="rounded-xs bg-accent-soft text-accent-fg">
            {p.s}
          </mark>
        ) : (
          <span key={i}>{p.s}</span>
        ),
      )}
    </>
  );
}

/** 合并日志的一行：成员容器名做成固定宽度的彩色标签（同一成员同一颜色），其后是原文 */
function MemberLine({ text, members, wrap, pattern }: { text: string; members: readonly string[]; wrap: boolean; pattern: string }) {
  const split = splitMember(text);
  const body = split ? split.rest : text;
  const hue = split ? memberHue(split.member, members) : 0;
  return (
    <>
      {split ? (
        <span className="w-32 shrink-0 truncate select-none" style={{ color: `oklch(0.78 0.12 ${hue})` }} title={split.member}>
          {split.member}
        </span>
      ) : null}
      <span className={clsx("min-w-0", wrap ? "whitespace-pre-wrap break-all" : "whitespace-pre")}>{pattern ? <Highlight text={body} pattern={pattern} /> : body}</span>
    </>
  );
}
