import type { CSSProperties } from "react";
import { clsx } from "clsx";
import { AlertTriangle, Lock, RotateCcw, Unlock, Wand2 } from "lucide-react";
import { ColorControl } from "./ColorControl";
import { OpticalDiagnosticsPanel } from "./OpticalDiagnosticsPanel";
import { ScalarControl, SelectControl } from "./TokenControls";
import { formatHex } from "./color-engine";
import { pickText } from "./token-schema";
import type { ThemeLabController } from "./useThemeLabController";

export function TokenGroupList({ ctrl }: { readonly ctrl: ThemeLabController }) {
  const {
    isZh,
    activeTab,
    onlyChanged,
    query,
    manifest,
    currentAccentColor,
    preserveManualAccent,
    visibleGroups,
    overrides,
    baselines,
    rawUnlocked,
    opticalDiagnostics,
  } = ctrl;

  const accentSwatchStyle = {
    "--studio-swatch": formatHex(currentAccentColor, true),
  } as CSSProperties;

  return (
    <div className="space-y-3">
      {/* 主色联动派生卡片（色彩页签顶部） */}
      {activeTab === "color" && !onlyChanged && !query ? (
        <div className="studio-card space-y-2 rounded-xl border p-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold">
              <Wand2 className="studio-text-accent size-3.5" />
              <span>{isZh ? "主色 OKLCH 联动派生" : "OKLCH Accent Harmony"}</span>
            </div>
            <label className="studio-text-secondary flex cursor-pointer items-center gap-1 text-[10px]">
              <input
                type="checkbox"
                checked={preserveManualAccent}
                onChange={(e) => ctrl.setPreserveManualAccent(e.target.checked)}
              />
              {isZh ? "保留手调项" : "Keep manual"}
            </label>
          </div>
          <div className="flex items-center gap-2">
            <label
              className="studio-swatch-dynamic relative size-7 shrink-0 cursor-pointer overflow-hidden rounded-md border"
              style={accentSwatchStyle}
              title={isZh ? "选择主色并一键联动派生" : "Pick seed accent"}
            >
              <input
                type="color"
                aria-label={isZh ? "主色派生种子色" : "Accent harmony seed"}
                value={formatHex(currentAccentColor, true)}
                onChange={(e) => ctrl.handleDeriveAccent(e.target.value)}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
            </label>
            <p className="studio-text-secondary min-w-0 flex-1 text-[10px] leading-snug">
              {isZh
                ? `按 ${manifest.colorScheme === "dark" ? "暗色" : "浅色"}极性协调生成主色、悬停、强调字、柔和底与反差按钮字色。`
                : `Derives accent, hover, tint, glow & accessible button ink for ${manifest.colorScheme} mode.`}
            </p>
            <button
              type="button"
              onClick={() => ctrl.handleDeriveAccent()}
              className="studio-btn-active shrink-0 rounded-md border px-2 py-1 text-[10.5px] font-medium"
            >
              {isZh ? "一键派生" : "Derive"}
            </button>
          </div>
        </div>
      ) : null}

      {/* 光影页签顶部：非阻塞光学诊断参考提示 */}
      {activeTab === "light" && !onlyChanged && !query ? (
        <OpticalDiagnosticsPanel diagnostics={opticalDiagnostics} isZh={isZh} />
      ) : null}

      {visibleGroups.length === 0 ? (
        <p className="studio-text-muted py-8 text-center text-[11px]">
          {onlyChanged
            ? isZh
              ? "当前分区尚无已修改的令牌。"
              : "No modified tokens in this section."
            : isZh
              ? "没有匹配的令牌。"
              : "No matching tokens."}
        </p>
      ) : (
        visibleGroups.map(({ meta, items }) => {
          const groupChangedCount = items.filter(
            (t) => t.name in overrides && overrides[t.name] !== baselines[t.name],
          ).length;
          const locked = Boolean(meta.guarded && !rawUnlocked);

          return (
            <section key={meta.id} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <h3 className="studio-text-secondary text-[11px] font-semibold">
                    {pickText(meta.label, isZh)}
                  </h3>
                  <span className="studio-text-muted font-mono text-[9.5px]">
                    {items.length}
                  </span>
                  {groupChangedCount > 0 ? (
                    <span className="studio-pill-accent rounded px-1 font-mono text-[9.5px]">
                      +{groupChangedCount}
                    </span>
                  ) : null}
                </div>

                <div className="flex items-center gap-1">
                  {meta.guarded ? (
                    <button
                      type="button"
                      onClick={() => ctrl.setRawUnlocked((v) => !v)}
                      className={clsx(
                        "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium",
                        rawUnlocked ? "studio-btn-warn" : "studio-btn-muted",
                      )}
                    >
                      {rawUnlocked ? <Unlock className="size-2.5" /> : <Lock className="size-2.5" />}
                      {rawUnlocked ? (isZh ? "已解锁" : "Unlocked") : isZh ? "解锁微调" : "Unlock"}
                    </button>
                  ) : null}
                  {groupChangedCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => ctrl.resetGroup(meta.id)}
                      className="studio-text-secondary inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] hover:bg-(--studio-bg-hover)"
                    >
                      <RotateCcw className="size-2.5" />
                      {isZh ? "重置本组" : "Reset"}
                    </button>
                  ) : null}
                </div>
              </div>

              {meta.guarded && meta.description ? (
                <div className="studio-banner-warn flex items-start gap-1.5 rounded-lg border px-2 py-1.5 text-[10px]">
                  <AlertTriangle className="mt-0.5 size-3 shrink-0" />
                  <span>{pickText(meta.description, isZh)}</span>
                </div>
              ) : null}

              {!locked ? (
                <div className="space-y-1">
                  {items.map((token) => {
                    if (token.kind === "color") {
                      return (
                        <ColorControl
                          key={token.name}
                          token={token}
                          baseline={baselines[token.name] ?? ""}
                          override={overrides[token.name]}
                          isZh={isZh}
                          onChange={(val, coalesce) => ctrl.setToken(token.name, val, { coalesce })}
                          onReset={() => ctrl.resetToken(token.name)}
                        />
                      );
                    }
                    if (token.kind === "select") {
                      return (
                        <SelectControl
                          key={token.name}
                          token={token}
                          baseline={baselines[token.name] ?? ""}
                          override={overrides[token.name]}
                          isZh={isZh}
                          onChange={(val) => ctrl.setToken(token.name, val, { immediate: true })}
                          onReset={() => ctrl.resetToken(token.name)}
                        />
                      );
                    }
                    return (
                      <ScalarControl
                        key={token.name}
                        token={token}
                        baseline={baselines[token.name] ?? ""}
                        override={overrides[token.name]}
                        isZh={isZh}
                        onChange={(val, coalesce) => ctrl.setToken(token.name, val, { coalesce })}
                        onReset={() => ctrl.resetToken(token.name)}
                      />
                    );
                  })}
                </div>
              ) : null}
            </section>
          );
        })
      )}
    </div>
  );
}
