import type { ExtComposeShowResult, ExtLogsExportResult, ExtTopResult } from "../../contract/contract";

/** 表格单元格：布尔和时间由页面按语言写（是 / 否、本地时间），别的原样 */
export type PanelCell = string | number | boolean | Date;

/** 表头：后端自带的文字原样显示；{ key } 是页面里 panel.<面板 id>.col.<key> 的文案 */
export type PanelColumn = string | { key: string };

/**
 * 面板内容（按种类）：table 是表头加行，kv 是一组 键 → 值（键写成 panel.<面板 id>.<key> 的文案），
 * logs 是整段文本（cut：超过后端上限被截断）
 */
export type PanelData =
  | { kind: "table"; columns: readonly PanelColumn[]; rows: readonly (readonly PanelCell[])[] }
  | { kind: "kv"; items: readonly { key: string; value: string | number }[] }
  | { kind: "logs"; text: string; cut: boolean };

/**
 * 每个扩展读的结果怎样整理成面板内容。
 */
export const PANEL_READERS: Readonly<Record<string, (result: never) => PanelData>> = {
  "service.ext.docker.top": (r: ExtTopResult): PanelData => ({ kind: "table", columns: r.titles ?? [], rows: r.processes ?? [] }),
  "service.ext.docker.compose.show": (r: ExtComposeShowResult): PanelData => ({
    kind: "table",
    columns: ["service", "container", "status", "health", "image", "id"].map((key) => ({ key })),
    rows: (r.members ?? []).map((m) => [m.service, m.container, m.status, m.health ?? "", m.image, m.id.slice(0, 12)]),
  }),
  "service.ext.docker.logs.export": (r: ExtLogsExportResult): PanelData => ({ kind: "logs", text: r.text ?? "", cut: r.cut ?? false }),
};
