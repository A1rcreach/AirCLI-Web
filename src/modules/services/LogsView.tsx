import { useActionMutation } from "../../api";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type UIEvent } from "react";
import { clsx } from "clsx";
import { ArrowDown, Check, ChevronDown, Eraser, Pause, Play, RotateCw, Scissors, SlidersHorizontal } from "lucide-react";
import { showBackendText } from "../../i18n/backend-text";
import { useI18n } from "../../i18n/i18n-context";
import { tKey } from "../../i18n/locale";
import { Button } from "../../components/base/Button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../components/base/DropdownMenu";
import { ActionButton } from "../../components/composite/ActionButton";
import { ErrorCallout } from "../../components/composite/ErrorCallout";
import { SearchInput } from "../../components/composite/SearchInput";
import { ImmersiveFrame, ImmersiveToggle } from "../../components/composite/ImmersiveFrame";
import { useShortcut } from "../../primitive/keyboard";
import { useSetSetting, useSettingValue } from "../../settings";
import { extActions } from "./ext";
import { LOG_MAX_LINES, LOG_RANGES, logMatcher, readSupport, type LogRange } from "./model";
import type { LogLine } from "./source";
import { toUnixMillis, unixSeconds } from "../../primitive/time";
import { useServiceDetail } from "./service-detail-context";
import { memberHue, splitMember } from "./model";
import { useSources } from "../../app/sources-context";
import { useTargetHostCapability } from "../../app/host-capability";
import { useLogStream } from "./use-streams";

const TAILS = ["100", "500", "1000", "2000"] as const;
const QUICK_RANGES: readonly LogRange[] = ["10m", "1h"];
const LOG_ROW_HEIGHT = 20;
const VIRTUAL_THRESHOLD = 150;
const VIRTUAL_OVERSCAN = 30;

/** 日志里常见的级别词：只给行染色，不做过滤 */
function levelOf(text: string): "error" | "warn" | null {
  if (/\b(error|err|fatal|panic|failed|failure|crit(ical)?)\b/i.test(text)) return "error";
  if (/\b(warn(ing)?)\b/i.test(text)) return "warn";
  return null;
}

/**
 * 日志标签页：工具条固定，日志区独立滚动、等宽。
 * 高频范围直出，其余范围与显示选项收进紧凑菜单；支持 / 聚焦搜索与 f 切换跟随；
 * 支持清空日志的容器就近在工具栏给出“清空日志”入口。
 */
export function LogsView({ since }: { since?: number }) {
  const { t, locale, text: renderText } = useI18n();
  const { services: source } = useSources();
  const { detail } = useServiceDetail();

  const s = detail.info;
  const noCaps = t("services.noCaps");
  const canRead = readSupport(s, "logs");
  const canFollow = readSupport(s, "logs.follow");
  const clearExt = useMemo(() => extActions(s).find((a) => a.key === "docker.logs.clear"), [s]);
  const clearHostCap = useTargetHostCapability(clearExt ? s.runtime : null);
  const clearSup = clearExt ? s.capabilities?.ext[clearExt.name] : undefined;
  const clearBlocked = clearHostCap.reason ?? (clearSup?.ok ? undefined : showBackendText(clearSup?.reason, renderText, noCaps));
  const clearLogs = useActionMutation({
    mutationFn: () => (clearExt ? source.ext(s.name, clearExt.op, {}) : Promise.resolve(undefined)),
    success: () => t("services.ext.done.docker.logs.clear", { name: s.name }),
    onSuccess: () => logs.reload(),
  });
  const tail = Number(useSettingValue<string>("service.logs_tail", "500")) || 500;
  const stamps = useSettingValue<boolean>("service.logs_timestamps", true);
  const wrap = useSettingValue<boolean>("service.logs_wrap", false);
  const setSetting = useSetSetting();
  const [span, setSpan] = useState<{ range: LogRange | null; since: number } | null>(since ? { range: null, since } : null);
  const range = span?.range ?? null;
  const [follow, setFollow] = useState(true);
  const [pattern, setPattern] = useState("");
  const [immersive, setImmersive] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const query = useMemo(() => (span ? { since: span.since } : { tail }), [span, tail]);
  const following = follow && canFollow.ok;
  const logs = useLogStream(source, s.name, query, following && canRead.ok);
  const match = useMemo(() => logMatcher(pattern), [pattern]);
  const shown = match ? logs.lines.filter((line) => match(line.text)) : logs.lines;
  const members = useMemo(() => (s.compose ? s.compose.members.map((m) => m.name) : null), [s.compose]);
  const highlightPattern = pattern && match ? pattern : "";

  // 键盘快捷键：经全局 ShortcutProvider 分发，/ 聚焦搜索，f 切换跟随
  useShortcut("services.logs.search", "/", () => {
    searchRef.current?.focus();
    searchRef.current?.select();
  });
  useShortcut("services.logs.follow", canFollow.ok ? "f" : null, () => {
    setFollow((prev) => !prev);
  });

  const box = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState(true);
  const [seen, setSeen] = useState(0);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(0);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    setViewportHeight(el.clientHeight);
    const ro = new ResizeObserver(() => {
      setViewportHeight(el.clientHeight);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [canRead.ok]);

  const virtualized = !wrap && shown.length > VIRTUAL_THRESHOLD && viewportHeight > 0;
  const startIdx = virtualized ? Math.max(0, Math.floor(scrollTop / LOG_ROW_HEIGHT) - VIRTUAL_OVERSCAN) : 0;
  const endIdx = virtualized
    ? Math.min(shown.length, Math.ceil((scrollTop + viewportHeight) / LOG_ROW_HEIGHT) + VIRTUAL_OVERSCAN)
    : shown.length;
  const visibleRows = virtualized ? shown.slice(startIdx, endIdx) : shown;
  const topSpacer = virtualized ? startIdx * LOG_ROW_HEIGHT : 0;
  const bottomSpacer = virtualized ? (shown.length - endIdx) * LOG_ROW_HEIGHT : 0;

  useLayoutEffect(() => {
    const el = box.current;
    if (el && pinned) {
      el.scrollTop = el.scrollHeight;
      if (virtualized) setScrollTop(el.scrollTop);
    }
  }, [shown.length, pinned, virtualized]);
  const onScroll = (e: UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (virtualized) setScrollTop(el.scrollTop);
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
    if (el) {
      el.scrollTop = el.scrollHeight;
      if (virtualized) setScrollTop(el.scrollTop);
    }
  };

  const time = useMemo(() => new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }), [locale]);
  const fmt = useCallback((l: LogLine) => time.format(new Date(toUnixMillis(unixSeconds(l.at)))), [time]);

  // 当前选中项是否落在“更多范围”下拉里（用于触发器高亮显示当前范围）
  const overflowActiveLabel = !span && String(tail) !== "500"
    ? t("services.logs.tail", { n: String(tail) })
    : range && !QUICK_RANGES.includes(range)
      ? tKey(t, "services.logs.range.", range)
      : null;

  if (!canRead.ok) {
    return <p className="p-6 text-sm text-fg-tertiary">{showBackendText(canRead.reason, renderText, noCaps)}</p>;
  }
  return (
    <ImmersiveFrame on={immersive} onExit={() => setImmersive(false)} label={t("services.logs.region")}>
      <div role="toolbar" aria-label={t("services.logs.toolbar")} className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-line-subtle px-4 py-2 narrow:px-6 narrow:py-2.5">
        {/* 高频常用范围直出 + 其余范围收进紧凑下拉 */}
        <div role="group" aria-label={t("services.logs.window")} className="inline-flex items-center rounded-md border border-line-subtle bg-surface p-0.5">
          <Seg
            on={!span && String(tail) === "500"}
            onClick={() => {
              setSpan(null);
              void setSetting("service.logs_tail", "500");
            }}
          >
            {t("services.logs.tail", { n: "500" })}
          </Seg>
          {LOG_RANGES.filter(([r]) => QUICK_RANGES.includes(r)).map(([r, secs]) => (
            <Seg key={r} on={range === r} onClick={() => setSpan({ range: r, since: Math.floor(Date.now() / 1000) - secs })}>
              {tKey(t, "services.logs.range.", r)}
            </Seg>
          ))}
          <span aria-hidden className="mx-0.5 my-1 w-px self-stretch bg-line-subtle" />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={t("services.logs.rangeMore")}
                className={clsx(
                  "inline-flex items-center gap-1 whitespace-nowrap rounded-sm px-2 py-1 text-xs transition-colors duration-fast narrow:py-0.5",
                  overflowActiveLabel ? "bg-selected font-medium text-fg shadow-[inset_0_0_0_1px_var(--color-border-default)]" : "text-fg-tertiary hover:bg-hover hover:text-fg",
                )}
              >
                <span>{overflowActiveLabel ?? t("services.logs.rangeMore")}</span>
                <ChevronDown aria-hidden className="size-3 opacity-75" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-44">
              <DropdownMenuGroup>
                <DropdownMenuLabel>{t("services.logs.window")}</DropdownMenuLabel>
                {TAILS.map((n) => {
                  const active = !span && String(tail) === n;
                  return (
                    <DropdownMenuItem
                      key={n}
                      icon={<Check aria-hidden className={clsx("size-3.5", active ? "text-accent-fg" : "opacity-0")} />}
                      onSelect={() => {
                        setSpan(null);
                        void setSetting("service.logs_tail", n);
                      }}
                    >
                      {t("services.logs.tail", { n })}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                {LOG_RANGES.map(([r, secs]) => {
                  const active = range === r;
                  return (
                    <DropdownMenuItem
                      key={r}
                      icon={<Check aria-hidden className={clsx("size-3.5", active ? "text-accent-fg" : "opacity-0")} />}
                      onSelect={() => setSpan({ range: r, since: Math.floor(Date.now() / 1000) - secs })}
                    >
                      {tKey(t, "services.logs.range.", r)}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="min-w-0 flex-1 narrow:w-60 narrow:flex-none">
          <SearchInput
            inputRef={searchRef}
            shortcutHint="/"
            mono
            label={t("services.logs.search")}
            clearLabel={t("services.search.clear")}
            placeholder={t("services.logs.searchPlaceholder")}
            value={pattern}
            onChange={setPattern}
          />
        </div>

        <div className="flex w-full items-center gap-1.5 narrow:ml-auto narrow:w-auto">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="secondary" icon={<SlidersHorizontal aria-hidden className="size-3.5" />}>
                {t("services.logs.display")}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-44">
              <DropdownMenuLabel>{t("services.logs.display")}</DropdownMenuLabel>
              <DropdownMenuCheckboxItem checked={stamps} onCheckedChange={(v) => void setSetting("service.logs_timestamps", Boolean(v))}>
                {t("services.logs.timestamps")}
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem checked={wrap} onCheckedChange={(v) => void setSetting("service.logs_wrap", Boolean(v))}>
                {t("services.logs.wrap")}
              </DropdownMenuCheckboxItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            size="sm"
            variant={following ? "primary" : "secondary"}
            icon={following ? <Pause aria-hidden className="size-3.5" /> : <Play aria-hidden className="size-3.5" />}
            unavailableReason={canFollow.ok ? undefined : showBackendText(canFollow.reason, renderText, noCaps)}
            aria-pressed={following}
            onClick={() => setFollow((f) => !f)}
          >
            {following ? t("services.logs.following") : t("services.logs.follow")}
          </Button>

          {clearExt ? (
            <ActionButton
              op={clearExt.op}
              resource={s.name}
              size="sm"
              variant="ghost"
              className="text-fg-tertiary hover:text-state-danger"
              icon={<Eraser aria-hidden className="size-3.5" />}
              blocked={clearBlocked}
              question={t("services.ext.confirm.docker.logs.clear", { name: s.name })}
              onRun={() =>
                void clearLogs.run()
              }
            >
              {t("services.logs.clear")}
            </ActionButton>
          ) : null}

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
              <>
                {topSpacer > 0 ? <div aria-hidden style={{ height: topSpacer }} /> : null}
                {visibleRows.map((l, idx) => (
                  <LogRow
                    key={l.at + ":" + (startIdx + idx)}
                    line={l}
                    stamps={stamps}
                    wrap={wrap}
                    members={members}
                    highlightPattern={highlightPattern}
                    fmt={fmt}
                  />
                ))}
                {bottomSpacer > 0 ? <div aria-hidden style={{ height: bottomSpacer }} /> : null}
              </>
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
        <span className="ac-log-member w-32 shrink-0 truncate select-none" style={{ "--log-member-hue": hue } as CSSProperties} title={split.member}>
          {split.member}
        </span>
      ) : null}
      <span className={clsx("min-w-0", wrap ? "whitespace-pre-wrap break-all" : "whitespace-pre")}>{pattern ? <Highlight text={body} pattern={pattern} /> : body}</span>
    </>
  );
}

const LogRow = memo(function LogRow({
  line,
  stamps,
  wrap,
  members,
  highlightPattern,
  fmt,
}: {
  line: LogLine;
  stamps: boolean;
  wrap: boolean;
  members: readonly string[] | null;
  highlightPattern: string;
  fmt: (l: LogLine) => string;
}) {
  const level = levelOf(line.text);
  return (
    <div
      className={clsx(
        "flex gap-3 border-l-2 px-3 hover:bg-hover narrow:gap-4 narrow:px-6",
        wrap && "[content-visibility:auto] [contain-intrinsic-size:auto_20px]",
        level === "error"
          ? "border-state-danger bg-state-danger-soft/40 text-state-danger"
          : level === "warn"
            ? "border-state-warning text-state-warning"
            : "border-transparent text-fg-secondary",
      )}
    >
      {stamps ? <span className="shrink-0 select-none text-fg-tertiary tabular-nums">{fmt(line)}</span> : null}
      {members ? (
        <MemberLine text={line.text} members={members} wrap={wrap} pattern={highlightPattern} />
      ) : (
        <span className={clsx("min-w-0", wrap ? "whitespace-pre-wrap break-all" : "whitespace-pre")}>
          {highlightPattern ? <Highlight text={line.text} pattern={highlightPattern} /> : line.text}
        </span>
      )}
    </div>
  );
});
