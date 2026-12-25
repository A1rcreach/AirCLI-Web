import { useState } from "react";
import { BookmarkPlus, Check, Copy, Download, Pencil, Trash2, Upload } from "lucide-react";
import type { ThemeName } from "../../theme/types";
import { exportPresetJson, exportTokensCssDiff, importPresetJson } from "./studio-codec";
import type { ThemeSnapshot } from "./studio-store";
import type { TokenOverrides } from "./token-schema";

interface PresetsPanelProps {
  readonly theme: ThemeName;
  readonly overrides: TokenOverrides;
  readonly baselines: Readonly<Record<string, string>>;
  readonly snapshots: readonly ThemeSnapshot[];
  readonly isZh: boolean;
  readonly onSaveSnapshot: (name: string) => void;
  readonly onLoadSnapshot: (snap: ThemeSnapshot) => void;
  readonly onRenameSnapshot: (id: string, name: string) => void;
  readonly onDeleteSnapshot: (id: string) => void;
  readonly onImportPatch: (targetTheme: ThemeName, patch: Record<string, string>) => void;
}

export function PresetsPanel({
  theme,
  overrides,
  baselines,
  snapshots,
  isZh,
  onSaveSnapshot,
  onLoadSnapshot,
  onRenameSnapshot,
  onDeleteSnapshot,
  onImportPatch,
}: PresetsPanelProps) {
  const [snapName, setSnapName] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [importText, setImportText] = useState("");
  const [importFeedback, setImportFeedback] = useState<{
    readonly ok: boolean;
    readonly messages: readonly string[];
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<"css" | "json" | null>(null);

  const cssDiff = exportTokensCssDiff(theme, overrides, baselines);
  const jsonPreset = exportPresetJson(theme, overrides, baselines);

  const copyText = (text: string, key: "css" | "json") => {
    void navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1600);
  };

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSave = () => {
    const clean = snapName.trim();
    if (!clean) return;
    onSaveSnapshot(clean);
    setSnapName("");
  };

  const handleImport = () => {
    const result = importPresetJson(importText);
    if (!result.ok) {
      setImportFeedback({ ok: false, messages: result.errors });
      return;
    }
    onImportPatch(result.theme, result.patch);
    const count = Object.keys(result.patch).length;
    const summary = isZh
      ? `已导入 ${count} 项令牌覆盖至 ${result.theme} 主题`
      : `Imported ${count} token(s) into ${result.theme}`;
    setImportFeedback({ ok: true, messages: [summary, ...result.warnings] });
    setImportText("");
  };

  const btnStyle = {
    background: "var(--studio-bg-elevated)",
    color: "var(--studio-fg)",
    borderColor: "var(--studio-border)",
  };

  return (
    <div className="min-w-0 space-y-3">
      {/* 1. 命名快照 */}
      <section className="space-y-2 rounded-lg border p-2.5" style={{ borderColor: "var(--studio-border-subtle)", background: "var(--studio-bg-elevated)" }}>
        <div className="flex items-center justify-between">
          <h4 className="text-[11px] font-semibold" style={{ color: "var(--studio-fg)" }}>
            {isZh ? "命名快照预设" : "Named Snapshots"}
          </h4>
          <span className="font-mono text-[10px]" style={{ color: "var(--studio-fg-muted)" }}>
            {snapshots.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={snapName}
            onChange={(e) => setSnapName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSave();
            }}
            placeholder={isZh ? "输入快照名称，如：曜光高对比版" : "Snapshot name…"}
            aria-label={isZh ? "快照名称" : "Snapshot name"}
            className="min-w-0 flex-1 rounded border px-2 py-1 text-[11px] focus:outline-none"
            style={{
              background: "var(--studio-bg-inset)",
              color: "var(--studio-fg)",
              borderColor: "var(--studio-border)",
            }}
          />
          <button
            type="button"
            onClick={handleSave}
            disabled={!snapName.trim()}
            className="inline-flex shrink-0 items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium disabled:opacity-40"
            style={{ background: "var(--studio-bg-active)", color: "var(--studio-accent)", borderColor: "var(--studio-accent)" }}
          >
            <BookmarkPlus className="size-3" />
            {isZh ? "保存" : "Save"}
          </button>
        </div>

        {snapshots.length === 0 ? (
          <p className="text-[10.5px]" style={{ color: "var(--studio-fg-muted)" }}>
            {isZh ? "暂无快照，调整后保存即可随时对比切换。" : "No snapshots saved yet."}
          </p>
        ) : (
          <div className="space-y-1">
            {snapshots.map((snap) => (
              <div
                key={snap.id}
                className="flex items-center justify-between gap-1.5 rounded border px-2 py-1"
                style={{ borderColor: "var(--studio-border-subtle)", background: "var(--studio-bg-inset)" }}
              >
                {renamingId === snap.id ? (
                  <input
                    type="text"
                    value={renameDraft}
                    autoFocus
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onBlur={() => {
                      if (renameDraft.trim()) onRenameSnapshot(snap.id, renameDraft.trim());
                      setRenamingId(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        if (renameDraft.trim()) onRenameSnapshot(snap.id, renameDraft.trim());
                        setRenamingId(null);
                      } else if (e.key === "Escape") {
                        setRenamingId(null);
                      }
                    }}
                    className="min-w-0 flex-1 rounded border px-1 py-0.5 text-[11px]"
                    style={{ background: "var(--studio-bg)", color: "var(--studio-fg)", borderColor: "var(--studio-accent)" }}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => onLoadSnapshot(snap)}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                    title={isZh ? "点击加载快照" : "Click to load snapshot"}
                  >
                    <span className="truncate text-[11px] font-medium" style={{ color: "var(--studio-fg)" }}>
                      {snap.name}
                    </span>
                    <span
                      className="shrink-0 rounded px-1 py-0.2 font-mono text-[9.5px]"
                      style={{ background: "var(--studio-bg-elevated)", color: "var(--studio-fg-secondary)" }}
                    >
                      {snap.theme} · {Object.keys(snap.patch).length}
                    </span>
                  </button>
                )}

                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    aria-label={isZh ? "重命名快照" : "Rename snapshot"}
                    onClick={() => {
                      setRenamingId(snap.id);
                      setRenameDraft(snap.name);
                    }}
                    className="inline-flex size-5 items-center justify-center rounded hover:bg-(--studio-bg-hover)"
                    style={{ color: "var(--studio-fg-muted)" }}
                  >
                    <Pencil className="size-3" />
                  </button>
                  <button
                    type="button"
                    aria-label={isZh ? "删除快照" : "Delete snapshot"}
                    onClick={() => onDeleteSnapshot(snap.id)}
                    className="inline-flex size-5 items-center justify-center rounded hover:bg-(--studio-bg-hover)"
                    style={{ color: "var(--studio-danger)" }}
                  >
                    <Trash2 className="size-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. tokens.css Diff 导出 */}
      <section className="min-w-0 space-y-1.5 overflow-hidden rounded-lg border p-2.5" style={{ borderColor: "var(--studio-border-subtle)", background: "var(--studio-bg-elevated)" }}>
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-[11px] font-semibold" style={{ color: "var(--studio-fg)" }}>
            tokens.css Diff
          </h4>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => copyText(cssDiff, "css")}
              className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px]"
              style={btnStyle}
            >
              {copiedKey === "css" ? <Check className="size-3" style={{ color: "var(--studio-ok)" }} /> : <Copy className="size-3" />}
              {copiedKey === "css" ? (isZh ? "已复制" : "Copied") : isZh ? "复制 CSS" : "Copy CSS"}
            </button>
            <button
              type="button"
              onClick={() => downloadFile(cssDiff, `theme-studio-${theme}-diff.css`, "text/css;charset=utf-8")}
              className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px]"
              style={btnStyle}
            >
              <Download className="size-3" />
              .css
            </button>
          </div>
        </div>
        <pre
          className="max-h-36 max-w-full overflow-x-auto overflow-y-auto rounded border p-2 font-mono text-[10px] leading-relaxed"
          style={{
            background: "var(--studio-bg-inset)",
            color: "var(--studio-fg-secondary)",
            borderColor: "var(--studio-border-subtle)",
          }}
        >
          {cssDiff}
        </pre>
      </section>

      {/* 3. JSON 预设导入/导出 */}
      <section className="space-y-2 rounded-lg border p-2.5" style={{ borderColor: "var(--studio-border-subtle)", background: "var(--studio-bg-elevated)" }}>
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-[11px] font-semibold" style={{ color: "var(--studio-fg)" }}>
            {isZh ? "JSON 预设导入 / 导出" : "JSON Preset Import / Export"}
          </h4>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => copyText(jsonPreset, "json")}
              className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px]"
              style={btnStyle}
            >
              {copiedKey === "json" ? <Check className="size-3" style={{ color: "var(--studio-ok)" }} /> : <Copy className="size-3" />}
              {copiedKey === "json" ? (isZh ? "已复制" : "Copied") : isZh ? "复制 JSON" : "Copy JSON"}
            </button>
            <button
              type="button"
              onClick={() => downloadFile(jsonPreset, `theme-studio-${theme}-preset.json`, "application/json;charset=utf-8")}
              className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px]"
              style={btnStyle}
            >
              <Download className="size-3" />
              .json
            </button>
          </div>
        </div>

        <textarea
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          rows={3}
          placeholder={isZh ? "粘贴 JSON 预设包（严格校验 CSS 注入与令牌白名单）…" : "Paste JSON preset envelope…"}
          aria-label={isZh ? "导入 JSON 预设" : "Import JSON preset"}
          className="w-full rounded border p-2 font-mono text-[10px] focus:outline-none"
          style={{
            background: "var(--studio-bg-inset)",
            color: "var(--studio-fg)",
            borderColor: "var(--studio-border)",
          }}
        />

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleImport}
            disabled={!importText.trim()}
            className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[10.5px] font-medium disabled:opacity-40"
            style={{ background: "var(--studio-bg-active)", color: "var(--studio-accent)", borderColor: "var(--studio-accent)" }}
          >
            <Upload className="size-3" />
            {isZh ? "校验并导入" : "Validate & Import"}
          </button>
        </div>

        {importFeedback ? (
          <div
            className="space-y-0.5 rounded border px-2 py-1.5 text-[10px]"
            style={{
              borderColor: importFeedback.ok ? "var(--studio-ok)" : "var(--studio-danger)",
              background: importFeedback.ok ? "var(--studio-ok-bg)" : "var(--studio-danger-bg)",
              color: importFeedback.ok ? "var(--studio-ok)" : "var(--studio-danger)",
            }}
          >
            {importFeedback.messages.map((msg, idx) => (
              <div key={idx}>{msg}</div>
            ))}
          </div>
        ) : null}
      </section>
    </div>
  );
}
