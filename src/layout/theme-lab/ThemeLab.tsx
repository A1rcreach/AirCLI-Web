import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { clsx } from "clsx";
import { Copy, Download, GripHorizontal, Lock, RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { useAdminVisible } from "../../access";
import { useOptionalTheme } from "../../theme/theme-context";
import { DEFAULT_THEME } from "../../theme/theme";
import type { ThemeName } from "../../theme/types";
import {
  LOCKED_TOKENS,
  OPTICAL_GROUPS,
  OPTICAL_TOKENS,
  exportTokenDiff,
  formatScalar,
  parseScalar,
  tokensForTheme,
  type OpticalGroup,
  type OpticalToken,
} from "./optical-tokens";
import {
  applyThemeLab,
  getThemeLabState,
  overridesFor,
  resetThemeLab,
  setThemeLabOverride,
  subscribeThemeLab,
} from "./preview-store";
import { useHudDrag } from "./use-hud-drag";


function readComputed(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** 读取基准值：临时撤掉本面板的行内覆盖，读 tokens.css 在当前主题下的计算值，再恢复。 */
function readBaselines(names: readonly string[]): Record<string, string> {
  const root = document.documentElement;
  const saved = names.map((n) => [n, root.style.getPropertyValue(n)] as const);
  for (const n of names) root.style.removeProperty(n);
  const out: Record<string, string> = {};
  for (const n of names) out[n] = readComputed(n);
  for (const t of OPTICAL_TOKENS) if (t.name in out && out[t.name] === "" && t.fallback) out[t.name] = t.fallback;
  for (const [n, v] of saved) if (v) root.style.setProperty(n, v);
  return out;
}

function useThemeLabState() {
  return useSyncExternalStore(subscribeThemeLab, getThemeLabState, getThemeLabState);
}

function TokenRow({ token, baseline, override, onChange }: {
  readonly token: OpticalToken;
  readonly baseline: string;
  readonly override: string | undefined;
  readonly onChange: (value: string) => void;
}) {
  const current = override ?? baseline;
  const changed = override !== undefined && override !== baseline;
  if (token.kind === "color") {
    return (
      <label className="flex items-center justify-between gap-2 py-1">
        <span className={clsx("truncate", changed ? "text-accent-fg" : "text-fg-secondary")}>{token.label}</span>
        <input
          type="text"
          value={current}
          aria-label={token.label}
          onChange={(e) => onChange(e.target.value)}
          className="w-44 rounded-md border border-line-subtle bg-inset/60 px-1.5 py-0.5 font-mono text-2xs text-fg"
        />
      </label>
    );
  }
  const parsed = parseScalar(current);
  if (!parsed) {
    return (
      <div className="flex items-center justify-between gap-2 py-1">
        <span className="truncate text-fg-secondary">{token.label}</span>
        <span className="font-mono text-2xs text-fg-tertiary" title={current}>非数值，只读</span>
      </div>
    );
  }
  return (
    <label className="flex flex-col gap-0.5 py-1">
      <span className="flex items-center justify-between gap-2">
        <span className={clsx("truncate", changed ? "text-accent-fg" : "text-fg-secondary")}>{token.label}</span>
        <span className="font-mono text-2xs tabular-nums text-fg">{formatScalar(parsed.value, parsed.unit || token.unit)}</span>
      </span>
      <input
        type="range"
        min={token.min}
        max={token.max}
        step={token.step}
        value={parsed.value}
        aria-label={token.label}
        onChange={(e) => onChange(formatScalar(Number(e.target.value), token.unit))}
        className="w-full accent-(--color-accent-solid)"
      />
    </label>
  );
}

function ThemeLabPanel({ onClose }: { readonly onClose: () => void }) {
  const themeCtx = useOptionalTheme();
  const theme: ThemeName = themeCtx?.theme ?? DEFAULT_THEME;
  const rootRef = useRef<HTMLElement>(null);
  const drag = useHudDrag(rootRef);
  const labState = useThemeLabState();
  const tokens = useMemo(() => tokensForTheme(theme), [theme]);
  const [exportedFor, setExportedFor] = useState<ThemeName | null>(null);
  const overrides = overridesFor(theme);

  // 基准值直接从 DOM 派生：依赖主题与预览状态，读取时临时撤掉行内覆盖
  const baselines = useMemo(
    () => readBaselines([...tokens.map((t) => t.name), ...LOCKED_TOKENS.map((t) => t.name)]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [theme, tokens, labState],
  );
  useEffect(() => {
    applyThemeLab(theme);
    drag.place();
  }, [theme, labState]); // eslint-disable-line react-hooks/exhaustive-deps

  const groups = useMemo(() => {
    const map = new Map<OpticalGroup, OpticalToken[]>();
    for (const t of tokens) map.set(t.group, [...(map.get(t.group) ?? []), t]);
    return [...map.entries()];
  }, [tokens]);

  const diff = () => exportTokenDiff(theme, overrides, baselines);
  const exported = exportedFor === theme ? exportTokenDiff(theme, overrides, baselines) : null;
  const changedCount = Object.entries(overrides).filter(([n, v]) => baselines[n] !== v).length;

  const download = () => {
    const blob = new Blob([diff()], { type: "text/css;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `theme-lab-${theme}-tokens.css`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const btn = "inline-flex items-center gap-1 rounded-md border border-line-subtle bg-surface/80 px-2 py-1 text-2xs font-medium text-fg-secondary transition-colors hover:bg-hover hover:text-fg";

  return (
    <aside
      ref={rootRef}
      aria-label="主题实验面板"
      data-theme-lab=""
      data-surface="overlay"
      data-lab-placed={drag.placed ? "true" : undefined}
      className={clsx(
        "fixed top-0 left-0 z-(--z-popover) flex max-h-[min(80dvh,640px)] w-80 flex-col rounded-xl border border-transparent material-overlay text-xs text-fg will-change-transform",
        !drag.placed && "pointer-events-none opacity-0",
      )}
    >
      <div
        data-lab-drag-handle=""
        {...drag.handleProps}
        className={clsx("flex touch-none items-center justify-between gap-2 px-3 py-2", drag.dragging ? "cursor-grabbing" : "cursor-grab")}
      >
        <div className="flex items-center gap-1.5 font-medium">
          <GripHorizontal aria-hidden className="size-3.5 text-fg-tertiary" />
          <SlidersHorizontal aria-hidden className="size-3.5 text-fg-tertiary" />
          <span>主题实验</span>
          <span className="rounded-sm bg-elevated px-1.5 py-0.5 font-mono text-2xs text-fg-secondary">{theme}</span>
        </div>
        <button type="button" aria-label="关闭主题实验面板" onClick={onClose} className="inline-flex size-6 items-center justify-center rounded-md text-fg-tertiary hover:bg-hover hover:text-fg">
          <X aria-hidden className="size-3.5" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto border-t border-line-subtle px-3 py-2">
        <p className="pb-1 text-2xs text-fg-tertiary">预览只改当前浏览器，不写入服务端。数值以 tokens.css 为基准。</p>
        {groups.map(([group, list]) => (
          <section key={group} className="border-b border-line-subtle/60 py-1">
            <h3 className="py-0.5 text-2xs font-medium text-fg-tertiary">{OPTICAL_GROUPS[group]}</h3>
            {list.map((token) => (
              <TokenRow
                key={token.name}
                token={token}
                baseline={baselines[token.name] ?? ""}
                override={overrides[token.name]}
                onChange={(value) => setThemeLabOverride(theme, token.name, value)}
              />
            ))}
          </section>
        ))}
        <section className="py-1">
          <h3 className="flex items-center gap-1 py-0.5 text-2xs font-medium text-fg-tertiary">
            <Lock aria-hidden className="size-3" />
            已锁定（原始色阶与文字颜色）
          </h3>
          {LOCKED_TOKENS.map((t) => (
            <div key={t.name} className="flex items-center justify-between gap-2 py-0.5" data-lab-locked={t.name}>
              <span className="truncate text-fg-tertiary">{t.label}</span>
              <span className="font-mono text-2xs text-fg-secondary">{baselines[t.name] || "—"}</span>
            </div>
          ))}
        </section>
        {exported !== null ? (
          <textarea readOnly value={exported} aria-label="导出的令牌差异" className="mt-1 h-28 w-full rounded-md border border-line-subtle bg-inset/60 p-1.5 font-mono text-2xs text-fg" />
        ) : null}
      </div>
      <div className="flex items-center justify-between gap-1.5 border-t border-line-subtle px-3 py-2">
        <span className="font-mono text-2xs text-fg-tertiary">已改 {changedCount} 项</span>
        <div className="flex items-center gap-1">
          <button type="button" className={btn} onClick={() => resetThemeLab(theme)}>
            <RotateCcw aria-hidden className="size-3" />
            还原
          </button>
          <button type="button" className={btn} onClick={() => setExportedFor(theme)}>
            <Copy aria-hidden className="size-3" />
            导出差异
          </button>
          <button type="button" aria-label="下载令牌差异" className={btn} onClick={download}>
            <Download aria-hidden className="size-3" />
          </button>
        </div>
      </div>
    </aside>
  );
}

/**
 * 主题实验入口：仅管理员可见（以服务端对 access.role.show（仅管理员角色可读）的裁决为准），懒加载面板主体。
 * 同时负责在主题切换时把该主题的本地预览覆盖应用到根元素。
 */
export function ThemeLab() {
  const admin = useAdminVisible("access.role.show");
  const themeCtx = useOptionalTheme();
  const theme: ThemeName = themeCtx?.theme ?? DEFAULT_THEME;
  const [open, setOpen] = useState(false);

  useEffect(() => {
    applyThemeLab(theme);
  }, [theme]);

  if (!admin) return null;
  return (
    <>
      {open ? null : (
        <button
          type="button"
          data-theme-lab-trigger=""
          aria-label="打开主题实验面板"
          onClick={() => setOpen(true)}
          className="fixed bottom-9 left-3 z-(--z-popover) inline-flex size-8 items-center justify-center rounded-full border border-transparent material-overlay text-fg-secondary hover:text-fg"
        >
          <SlidersHorizontal aria-hidden className="size-4" />
        </button>
      )}
      {open ? <ThemeLabPanel onClose={() => setOpen(false)} /> : null}
    </>
  );
}
