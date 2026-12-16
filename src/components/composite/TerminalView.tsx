import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { clsx } from "clsx";
import { keyToInput, pasteToInput, spansOf, type TermColor, type TermScreen, type TermStyle } from "../../primitive/terminal";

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

function spanStyle(s: TermStyle): CSSProperties | undefined {
  // 粗体的标准 8 色按 xterm 习惯提亮
  const fg = s.bold && typeof s.fg === "number" && s.fg < 8 ? s.fg + 8 : s.fg;
  let color = cssColor(fg);
  let background = cssColor(s.bg);
  if (s.inverse) [color, background] = [background ?? "var(--term-bg)", color ?? "var(--term-fg)"];
  if (!color && !background && !s.bold && !s.dim && !s.italic && !s.underline) return undefined;
  return {
    color,
    background,
    fontWeight: s.bold ? 650 : undefined,
    opacity: s.dim ? 0.6 : undefined,
    fontStyle: s.italic ? "italic" : undefined,
    textDecoration: s.underline ? "underline" : undefined,
  };
}

const LINE_EM = 1.45;

/**
 * xterm 风格的终端窗口：标题栏（三个窗口点、标题、右侧状态）+ 等宽屏幕，屏幕内容来自终端屏幕模型（primitive/terminal）。
 * 给了 onInput 就是可输入的：点屏幕聚焦（焦点在一个看不见的文本框上，全局快捷键不会抢键，输入法也能用），
 * 按键按 xterm 序列交出，粘贴的换行变回车；光标是一块闪烁的方块。onResize 报告按容器大小算出的列数与行数（字符格按实际字体量）。
 * 屏幕区自己滚动，新输出时如果本来就在底部就跟到底。
 */
export function TerminalView({ screen, title, status, label, onInput, onResize, focusKey }: { screen: TermScreen; title: string; status?: ReactNode; label: string; onInput?: (data: string) => void; onResize?: (cols: number, rows: number) => void; focusKey?: string }) {
  const pre = useRef<HTMLPreElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const stick = useRef(true);
  const [focused, setFocused] = useState(false);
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
    const el = pre.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [screen]);

  const cursorLine = screen.lines.length - screen.rows + screen.cursor.row;
  return (
    <figure aria-label={label} className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-line-subtle bg-[var(--term-bg)] shadow-[var(--term-shadow)]">
      <figcaption className="flex shrink-0 items-center gap-3 border-b border-[var(--term-0)] bg-[linear-gradient(180deg,var(--term-0),var(--term-bg))] px-4 py-2.5">
        <span aria-hidden className="flex gap-1.5">
          <span className="size-2.5 rounded-full bg-[var(--term-1)] opacity-80" />
          <span className="size-2.5 rounded-full bg-[var(--term-3)] opacity-80" />
          <span className="size-2.5 rounded-full bg-[var(--term-2)] opacity-80" />
        </span>
        <span className="min-w-0 flex-1 truncate text-center font-mono text-xs text-[var(--term-7)]">{title}</span>
        <span className="shrink-0">{status}</span>
      </figcaption>
      <pre
        ref={pre}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 8;
        }}
        onMouseUp={() => {
          if (live && !window.getSelection()?.toString()) input.current?.focus();
        }}
        className={clsx("relative min-h-0 flex-1 overflow-auto overscroll-contain px-4 py-3 font-mono text-[13px] text-[var(--term-fg)] selection:bg-[var(--term-6)] selection:text-[var(--term-bg)]", live && "cursor-text")}
        style={{ lineHeight: LINE_EM }}
      >
        <span ref={probe} aria-hidden className="invisible absolute left-0 top-0 whitespace-pre">
          {"MMMMMMMMMM"}
        </span>
        <code className="block">
          {screen.lines.map((line, i) => (
            <div key={i} className="min-h-[1.45em] whitespace-pre">
              {i === cursorLine && live ? <CursorLine line={line} col={screen.cursor.col} focused={focused} /> : spansOf(line).map((sp, j) => (
                <span key={j} style={spanStyle(sp.style)}>
                  {sp.text}
                </span>
              ))}
            </div>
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
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            const data = keyToInput(e);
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
            onInput(pasteToInput(e.clipboardData.getData("text")));
          }}
          onChange={(e) => {
            if (!(e.nativeEvent as InputEvent).isComposing) e.currentTarget.value = "";
          }}
        />
      ) : null}
    </figure>
  );
}

/** 光标所在的行：光标格画成方块（失焦时是空心框） */
function CursorLine({ line, col, focused }: { line: TermScreen["lines"][number]; col: number; focused: boolean }) {
  const before = line.slice(0, col);
  const at = line[col];
  const after = line.slice(col + 1);
  return (
    <>
      {spansOf(before).map((sp, j) => (
        <span key={"b" + j} style={spanStyle(sp.style)}>
          {sp.text}
        </span>
      ))}
      <span aria-hidden className={clsx("rounded-[1px]", focused ? "animate-term-cursor bg-[var(--term-6)] text-[var(--term-bg)]" : "outline outline-1 -outline-offset-1 outline-[var(--term-6)]")}>
        {at?.ch ?? " "}
      </span>
      {spansOf(after).map((sp, j) => (
        <span key={"a" + j} style={spanStyle(sp.style)}>
          {sp.text}
        </span>
      ))}
    </>
  );
}
