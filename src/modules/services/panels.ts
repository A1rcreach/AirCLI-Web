import { extensions } from "../../contract/catalog/extensions";
import { panels } from "../../contract/catalog/panels";
import type {
  ExtComposeShowResult,
  ExtLogsExportResult,
  ExtTopResult,
} from "../../contract/contract";
import type { ExtensionDescriptor } from "../../domain-ui/runtime-ext";
import type { OpName } from "../../control";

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
export const PANEL_READERS = {
  "service.ext.docker.top": (r: ExtTopResult): PanelData => ({ kind: "table", columns: r.titles ?? [], rows: r.processes ?? [] }),
  "service.ext.docker.compose.show": (r: ExtComposeShowResult): PanelData => ({
    kind: "table",
    columns: ["service", "container", "status", "health", "image", "id"].map((key) => ({ key })),
    rows: (r.members ?? []).map((m) => [m.service, m.container, m.status, m.health ?? "", m.image, m.id.slice(0, 12)]),
  }),
  "service.ext.docker.logs.export": (r: ExtLogsExportResult): PanelData => ({ kind: "logs", text: r.text ?? "", cut: r.cut ?? false }),
} as const;

export type PanelReadOp = keyof typeof PANEL_READERS;

export function isPanelReadOp(op: OpName): op is PanelReadOp {
  return op in PANEL_READERS;
}

type PanelDescriptor = (typeof panels)[number];
const EXTENSIONS: readonly ExtensionDescriptor[] = extensions;
const PANELS: readonly PanelDescriptor[] = panels;

/** 前端认得的面板种类（后端只声明种类，前端不认运行时）；别的种类先不出现。terminal 是会话面板（不经 PANEL_READERS） */
export const PANEL_KINDS = ["table", "kv", "logs", "terminal"] as const;
export type PanelKind = (typeof PANEL_KINDS)[number];

export interface ServicePanel {
  id: string;
  /** 标签标题的 i18n 键（后端声明） */
  title: string;
  kind: PanelKind;
  /** 填充它的扩展读 op */
  readOp: OpName;
}

const asPanel = (p: PanelDescriptor): ServicePanel | null => {
  const kind = PANEL_KINDS.find((k) => k === p.kind);
  const read = EXTENSIONS.find((d) => d.runtime === p.runtime && d.name === p.read);
  return kind && read && read.scope === "service" && (kind === "terminal" ? "session" in read && read.session : isPanelReadOp(read.op))
    ? { id: p.id, title: p.title, kind, readOp: read.op }
    : null;
};

/** 面板的声明（按 id）；认不得的种类没有 */
export function panelOf(id: string): ServicePanel | null {
  const p = PANELS.find((x) => x.id === id);
  return p ? asPanel(p) : null;
}
