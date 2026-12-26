import { useContext, useEffect, useRef, useState } from "react";
import { clsx } from "clsx";
import { Sparkles } from "lucide-react";
import { useAdminVisible } from "../../access";
import { I18nContext } from "../../i18n/i18n-context";
import { DEFAULT_THEME } from "../../theme/theme";
import { useOptionalTheme } from "../../theme/theme-context";
import type { ThemeName } from "../../theme/types";
import { ContrastPanel } from "./ContrastPanel";
import { PresetsPanel } from "./PresetsPanel";
import { ThemeLabHeader } from "./ThemeLabHeader";
import { TokenGroupList } from "./TokenGroupList";
import { applyThemeStudioNow, overridesForTheme } from "./studio-store";
import { useThemeLabController, useThemeStudioState } from "./useThemeLabController";
import "./theme-studio.css";

function ThemeStudioPanel({ onClose }: { readonly onClose: () => void }) {
  const rootRef = useRef<HTMLElement>(null);
  const ctrl = useThemeLabController(rootRef);
  const { isFloating, uiPrefs, activeTab, isZh } = ctrl;

  return (
    <aside
      ref={rootRef}
      aria-label={isZh ? "主题实验工作台" : "Theme Studio"}
      data-theme-lab=""
      data-studio-dock={uiPrefs.dockMode}
      data-lab-placed={isFloating ? undefined : "true"}
      className={clsx(
        "theme-studio-shell fixed z-(--z-float) flex flex-col text-xs will-change-transform",
        isFloating
          ? "top-0 left-0 w-[392px] max-w-[calc(100vw-24px)] rounded-2xl"
          : "top-14 right-3 bottom-9 w-[400px] max-w-[calc(100vw-24px)] rounded-2xl",
        isFloating && !uiPrefs.collapsed && "max-h-[min(84dvh,760px)]",
        uiPrefs.collapsed && "bottom-auto max-h-none",
      )}
    >
      <ThemeLabHeader ctrl={ctrl} onClose={onClose} />

      {!uiPrefs.collapsed ? (
        <div className="studio-divider min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto border-t px-3 py-2.5">
          {activeTab === "contrast" ? (
            <ContrastPanel
              evaluations={ctrl.contrastEvaluations}
              isZh={isZh}
              onApplySuggestion={(tokenName, val) => ctrl.setToken(tokenName, val, { immediate: true })}
            />
          ) : activeTab === "presets" ? (
            <PresetsPanel
              theme={ctrl.theme}
              overrides={ctrl.overrides}
              baselines={ctrl.baselines}
              snapshots={ctrl.studioState.snapshots}
              isZh={isZh}
              onSaveSnapshot={ctrl.saveSnapshot}
              onLoadSnapshot={ctrl.handleLoadSnapshot}
              onRenameSnapshot={ctrl.renameSnapshot}
              onDeleteSnapshot={ctrl.deleteSnapshot}
              onImportPatch={ctrl.handleImportPatch}
            />
          ) : (
            <TokenGroupList ctrl={ctrl} />
          )}
        </div>
      ) : null}
    </aside>
  );
}

/** 管理员专属主题实验工作台：仅管理员可见，支持全维色彩与光学微调、非阻塞光学诊断、A/B 对比与安全导入导出。 */
export function ThemeLab() {
  const isAdmin = useAdminVisible("access.role.show");
  const themeCtx = useOptionalTheme();
  const i18n = useContext(I18nContext);
  const isZh = (i18n?.locale ?? "zh-CN").startsWith("zh");
  const theme: ThemeName = themeCtx?.theme ?? DEFAULT_THEME;
  const studioState = useThemeStudioState();
  const [open, setOpen] = useState(false);

  const overrideCount = Object.keys(overridesForTheme(theme, studioState)).length;

  useEffect(() => {
    if (!isAdmin) return;
    applyThemeStudioNow(theme);
  }, [isAdmin, theme]);

  if (!isAdmin) return null;

  return (
    <>
      {!open ? (
        <button
          type="button"
          data-theme-lab-trigger=""
          aria-label={isZh ? "打开主题工作台" : "Open Theme Studio"}
          onClick={() => setOpen(true)}
          className="theme-studio-trigger fixed right-3 bottom-9 z-(--z-float) inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-transform hover:scale-[1.02]"
        >
          <Sparkles aria-hidden className="studio-text-accent size-3.5" />
          <span>{isZh ? "主题工作台" : "Theme Studio"}</span>
          {overrideCount > 0 ? (
            <span className="studio-pill-accent rounded-full px-1.5 py-0.2 font-mono text-[10px] font-semibold tabular-nums">
              {overrideCount}
            </span>
          ) : null}
        </button>
      ) : null}
      {open ? <ThemeStudioPanel onClose={() => setOpen(false)} /> : null}
    </>
  );
}
