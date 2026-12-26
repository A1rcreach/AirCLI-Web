import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { clsx } from "clsx";
import { Maximize2, Minimize2 } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { ImmersiveFrame } from "../../components/composite/ImmersiveFrame";
import { focusToInput, keyToInput, mouseToInput, pasteToInput, spansOf, wheelToArrows, type CursorShape, type MouseLike, type TermCell, type TermColor, type TermLine, type TermScreen, type TermStyle } from "../../primitive/terminal";

/** 256 色：0–15 走调色板 token，16–231 是 6×6×6 色立方，232–255 是灰阶；#rrggbb 原样 */
function cssColor(c: TermColor): string | undefined {
  if (c === null) return undefined;
  if (typeof c === "string") return c;
  if (c < 16) return "var(--term-" + c + ")";
  if (c < 232) {
    const v = c - 16;
    const level = (x: number) => (x === 0 ? 0 : 55 + x * 40);
    return "rgb(" + level(Math.floor(v / 36)) + " " + level(Math.floor(v / 6) % 6) + " " + level(v % 6) + ")";
  }
  const g = 8 + (c - 232) * 10;
  return "rgb(" + g + " " + g + " " + g + ")";
}

function spanStyle(s: TermStyle, wide?: true): CSSProperties | undefined {
  // 粗体的标准 8 色按 xterm 习惯提亮
  const fg = s.bold && typeof s.fg === "number" && s.fg < 8 ? s.fg + 8 : s.fg;
  let color = cssColor(fg);
  let background = cssColor(s.bg);
  if (s.inverse) [color, background] = [background ?? "var(--term-bg)", color ?? "var(--term-fg)"];
  if (s.hidden) color = "transparent";
  const lines = [s.underline ? "underline" : "", s.strike ? "line-through" : ""].filter(Boolean).join(" ");
  if (!color && !background && !s.bold && !s.dim && !s.italic && !lines && !wide) return undefined;
  return {
    color,
    background,
    fontWeight: s.bold ? 650 : undefined,
    opacity: s.dim ? 0.6 : undefined,
    fontStyle: s.italic ? "italic" : undefined,
    textDecoration: lines || undefined,
    // 宽字符固定占两格，不管字体里这个字多宽
    display: wide ? "inline-block" : undefined,
    width: wide ? "2ch" : undefined,
  };
}

const LINE_EM = 1.45;
const BLANK: TermCell = { ch: " ", style: { fg: null, bg: null, bold: false, dim: false, italic: false, underline: false, inverse: false, strike: false, hidden: false } };

function Spans({ line, prefix }: { line: TermLine; prefix: string }) {
  return (
    <>
      {spansOf(line).map((sp, j) => (
        <span key={prefix + j} style={spanStyle(sp.style, sp.wide)}>
          {sp.text}
        </span>
      ))}
    </>
  );
}

/** 光标格：方块（失焦时是空心框）、下划线或竖条，随程序设的形状 */
function cursorClass(shape: CursorShape, focused: boolean): string {
  if (!focused) return "outline outline-1 -outline-offset-1 outline-[var(--term-6)]";
  if (shape === "underline") return "animate-term-cursor border-b-2 border-[var(--term-6)]";
  if (shape === "bar") return "animate-term-cursor border-l-2 border-[var(--term-6)]";
  return "animate-term-cursor rounded-[1px] border-[var(--term-6)] bg-[var(--term-6)] text-[var(--term-bg)]";
}

/** 一行；没动的行（引用不变）不重画。cursor 是光标所在列，没有光标为 null */
const Row = memo(function Row({ line, cursor, shape, focused }: { line: TermLine; cursor: number | null; shape: CursorShape; focused: boolean }) {
  if (cursor === null) {
    return (
      <div className="min-h-[1.45em] whitespace-pre">
        <Spans line={line} prefix="s" />
      </div>
    );
  }
  const cells = line.length > cursor ? line : [...line, ...Array.from({ length: cursor + 1 - line.length }, () => BLANK)];
  const at = cells[cursor] as TermCell;
  return (
    <div className="min-h-[1.45em] whitespace-pre">
      <Spans line={cells.slice(0, cursor)} prefix="b" />
      <span aria-hidden className={clsx(cursorClass(shape, focused), at.wide && "inline-block w-[2ch]")}>
        {at.ch || " "}
      </span>
      <Spans line={cells.slice(cursor + (at.wide ? 2 : 1))} prefix="a" />
    </div>
  );
});

/**
 * xterm 风格的终端窗口：标题栏（三个窗口点、标题、右侧状态）+ 等宽屏幕，屏幕内容来自终端屏幕模型（primitive/terminal）。
 * 给了 onInput 就是可输入的：点屏幕聚焦（焦点在一个看不见的文本框上，全局快捷键不会抢键，输入法也能用），
 * 按键按 xterm 序列交出（应用光标键模式、括号粘贴、焦点事件、鼠标上报都跟随程序开的模式），粘贴的换行变回车；
 * 备用屏（vim、less、top、htop）上滚轮：程序开了鼠标上报就上报，没开就当方向键。
 * 光标按程序设的形状画；窗口标题优先用程序设的（OSC 0 / 2）。
 * onResize 报告按容器大小算出的列数与行数（字符格按实际字体量）。主屏自己滚动，新输出时如果本来就在底部就跟到底。
 */
export function TerminalView({ screen, title, status, label, onInput, onResize, focusKey }: { screen: TermScreen; title: string; status?: ReactNode; label: string; onInput?: (data: string) => void; onResize?: (cols: number, rows: number) => void; focusKey?: string }) {
  const pre = useRef<HTMLPreElement>(null);
  const code = useRef<HTMLElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const stick = useRef(true);
  const pressed = useRef<0 | 1 | 2 | null>(null);
  const latest = useRef({ screen, onInput });
  const { t } = useI18n();
  const [focused, setFocused] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const live = Boolean(onInput);

  useEffect(() => {
    const el = pre.current;
    const cell = probe.current;
    if (!el || !cell || !onResize || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const w = cell.getBoundingClientRect().width / 10;
      const h = cell.getBoundingClientRect().height;
      const style = getComputedStyle(el);
      const width = el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const height = el.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      if (w > 0 && h > 0 && width > 0 && height > 0) onResize(Math.max(20, Math.floor(width / w)), Math.max(5, Math.floor(height / h)));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, [onResize]);

  useEffect(() => {
    if (live && focusKey) input.current?.focus();
  }, [live, focusKey]);

  useLayoutEffect(() => {
    latest.current = { screen, onInput };
    const el = pre.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [screen, onInput]);

  /** 指针所在的屏幕格（从 0 起，夹在屏幕内） */
  const cellAt = (clientX: number, clientY: number) => {
    const rect = code.current?.getBoundingClientRect();
    const size = probe.current?.getBoundingClientRect();
    if (!rect || !size || size.width === 0) return null;
    const { screen: sc } = latest.current;
    const col = Math.floor((clientX - rect.left) / (size.width / 10));
    const row = Math.floor((clientY - rect.top) / size.height) - (sc.lines.length - sc.rows);
    return { col: Math.min(sc.cols - 1, Math.max(0, col)), row: Math.min(sc.rows - 1, Math.max(0, row)) };
  };

  const report = (e: MouseEvent | React.MouseEvent, kind: MouseLike["kind"], button: MouseLike["button"]): boolean => {
    const { screen: sc, onInput: send } = latest.current;
    if (!send || e.shiftKey) return false;
    const pos = cellAt(e.clientX, e.clientY);
    if (!pos) return false;
    const data = mouseToInput({ kind, button, ...pos, shiftKey: e.shiftKey, altKey: e.altKey, ctrlKey: e.ctrlKey }, sc.modes);
    if (data === null) return false;
    send(data);
    return true;
  };

  useEffect(() => {
    const el = pre.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const { screen: sc, onInput: send } = latest.current;
      if (!send || e.deltaY === 0) return;
      const direction = e.deltaY < 0 ? "up" : "down";
      const pos = cellAt(e.clientX, e.clientY);
      const data = sc.modes.mouse !== 0 && sc.modes.mouseSgr && pos && !e.shiftKey ? mouseToInput({ kind: "wheel", button: null, wheel: direction, ...pos, shiftKey: false, altKey: e.altKey, ctrlKey: e.ctrlKey }, sc.modes) : sc.alt ? wheelToArrows(direction, sc.modes.appCursor) : null;
      if (data === null) return;
      e.preventDefault();
      send(data);
    };
    // 要能 preventDefault，所以不能用 React 的（被动）onWheel
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const cursorLine = screen.lines.length - screen.rows + screen.cursor.row;
  const showCursor = live && screen.modes.cursorVisible;
  return (
    <>
      <ImmersiveFrame on={expanded} onExit={() => setExpanded(false)} label={label}>
      <figure aria-label={label} className={clsx("relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--term-bg)] shadow-[var(--term-shadow)]", expanded ? "rounded-none" : "rounded-xl border border-line-subtle")}>
        <figcaption className="flex shrink-0 items-center gap-3 border-b border-[var(--term-0)] bg-[linear-gradient(180deg,var(--term-0),var(--term-bg))] px-3 py-2 narrow:px-4 narrow:py-2.5">
          <span aria-hidden className="flex gap-1.5">
            <span className="size-2.5 rounded-full bg-[var(--term-1)] opacity-80" />
            <span className="size-2.5 rounded-full bg-[var(--term-3)] opacity-80" />
            <span className="size-2.5 rounded-full bg-[var(--term-2)] opacity-80" />
          </span>
          <span className="min-w-0 flex-1 truncate text-center font-mono text-xs text-[var(--term-7)]">{screen.title || title}</span>
          <span className="shrink-0">{status}</span>
          <button
            type="button"
            aria-label={expanded ? t("terminal.collapse") : t("terminal.expand")}
            aria-pressed={expanded}
            title={expanded ? t("terminal.collapse") : t("terminal.expand")}
            onClick={() => {
              setExpanded((v) => !v);
              input.current?.focus();
            }}
            className="grid size-8 shrink-0 place-items-center rounded-md text-[var(--term-7)] narrow:size-6 transition-colors hover:bg-[var(--term-0)] hover:text-[var(--term-fg)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--term-6)]"
          >
            {expanded ? <Minimize2 aria-hidden className="size-3.5" /> : <Maximize2 aria-hidden className="size-3.5" />}
          </button>
        </figcaption>
        <pre
          ref={pre}
          onScroll={(e) => {
            const el = e.currentTarget;
            stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 8;
          }}
          onMouseDown={(e) => {
            if (live && report(e, "down", e.button === 1 ? 1 : e.button === 2 ? 2 : 0)) {
              pressed.current = e.button === 1 ? 1 : e.button === 2 ? 2 : 0;
              e.preventDefault();
              input.current?.focus();
            }
          }}
          onMouseMove={(e) => {
            if (live && (pressed.current !== null || latest.current.screen.modes.mouse === 1003)) report(e, "move", pressed.current);
          }}
          onMouseUp={(e) => {
            const button = pressed.current;
            pressed.current = null;
            if (live && button !== null && report(e, "up", button)) return;
            if (live && !window.getSelection()?.toString()) input.current?.focus();
          }}
          onContextMenu={(e) => {
            if (live && latest.current.screen.modes.mouse !== 0 && !e.shiftKey) e.preventDefault();
          }}
          className={clsx("relative min-h-0 flex-1 overscroll-contain px-3 py-2.5 font-mono text-xs narrow:px-4 narrow:py-3 narrow:text-[13px] text-[var(--term-fg)] selection:bg-[var(--term-6)] selection:text-[var(--term-bg)]", screen.alt ? "overflow-hidden" : "overflow-auto", live && "cursor-text")}
          style={{ lineHeight: LINE_EM }}
        >
          <span ref={probe} aria-hidden className="invisible absolute left-0 top-0 whitespace-pre">
            {"MMMMMMMMMM"}
          </span>
          <code ref={code} className="block">
            {screen.lines.map((line, i) => (
              <Row key={i} line={line} cursor={showCursor && i === cursorLine ? screen.cursor.col : null} shape={screen.cursorShape} focused={focused} />
            ))}
          </code>
        </pre>
        {onInput ? (
          <textarea
            ref={input}
            aria-label={label}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            className="absolute size-px opacity-0"
            onFocus={() => {
              setFocused(true);
              if (screen.modes.focusReporting) onInput(focusToInput(true));
            }}
            onBlur={() => {
              setFocused(false);
              if (screen.modes.focusReporting) onInput(focusToInput(false));
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              const data = keyToInput(e, screen.modes);
              if (data === null) return;
              e.preventDefault();
              e.stopPropagation();
              stick.current = true;
              onInput(data);
            }}
            onCompositionEnd={(e) => {
              if (e.data) onInput(e.data);
              e.currentTarget.value = "";
            }}
            onPaste={(e) => {
              e.preventDefault();
              stick.current = true;
              onInput(pasteToInput(e.clipboardData.getData("text"), screen.modes));
            }}
            onChange={(e) => {
              if (!(e.nativeEvent as InputEvent).isComposing) e.currentTarget.value = "";
            }}
          />
        ) : null}
      </figure>
      </ImmersiveFrame>
    </>
  );
}
