import { extensions, panels } from "../../contract/contract";
import type { Service } from "./source";

/** 契约里一条扩展操作的声明（contract.ts 的 extensions）：运行时专有的操作，名字、读写、危险级别、撤销方式都由后端声明 */
interface ExtensionDescriptor {
  readonly op: string;
  readonly runtime: string;
  readonly name: string;
  readonly scope: string;
  readonly effect: string;
  readonly danger?: string;
  readonly undo?: string;
  readonly panel?: string;
  readonly replaces?: boolean;
}
interface PanelDescriptor {
  readonly id: string;
  readonly runtime: string;
  readonly title: string;
  readonly kind: string;
  readonly read: string;
}
const EXTENSIONS: readonly ExtensionDescriptor[] = extensions;
const PANELS: readonly PanelDescriptor[] = panels;

/** 服务详情里的一个扩展写动作：能不能做看 capabilities.ext[name]，确认档位看权限快照里 op 的档位 */
export interface ExtAction {
  name: string;
  op: string;
  /** high：管理员专属、长按确认 */
  danger: "normal" | "high";
  /** final：不可撤销；replaces：换掉了对象（服务的身份跟着变） */
  undo: "reversible" | "final";
  replaces: boolean;
}

/**
 * 扩展的参数表单：契约只给参数的类型，没有字段说明，所以前端按名字认得的扩展才有表单（docker 的 kill、remove、purge、recreate）。
 * text 是可留空的文本（留空不传），flag 是开关（关着不传）；没有表单的扩展点一下（按确认档位确认）就做。
 */
export interface ParamField {
  key: string;
  kind: "text" | "flag";
  mono?: boolean;
}
const FORCE: ParamField = { key: "force", kind: "flag" };
export const EXT_PARAMS: Readonly<Record<string, readonly ParamField[]>> = {
  kill: [{ key: "signal", kind: "text", mono: true }],
  remove: [FORCE],
  purge: [FORCE],
  recreate: [{ key: "image", kind: "text", mono: true }],
};
/** 有文案（services.ext.<名字> 一组）的扩展；别的扩展用它声明的名字 */
export const EXT_LABELED = ["pause", "unpause", "kill", "logs.clear", "remove", "purge", "recreate"] as const;

/** 前端认得的面板种类（后端只声明种类，前端不认运行时）；别的种类先不出现 */
export const PANEL_KINDS = ["table", "logs"] as const;
export type PanelKind = (typeof PANEL_KINDS)[number];

export interface ServicePanel {
  id: string;
  /** 标签标题的 i18n 键（后端声明） */
  title: string;
  kind: PanelKind;
  /** 填充它的扩展读 op */
  readOp: string;
}

/**
 * 服务现在能做的扩展写动作：后端能力描述符的 ext 里有的、契约声明为服务作用域的写。
 * 顺序：可撤销的在前，高危的在后，同级按名字。能力描述符里没有的（别的运行时的、只给 airctl 自己计划用的）不出现。
 */
export function extActions(s: Service): ExtAction[] {
  const ext = s.capabilities?.ext ?? {};
  return EXTENSIONS.filter((d) => d.runtime === s.runtime && d.scope === "service" && d.effect === "write" && d.name in ext)
    .map((d): ExtAction => ({ name: d.name, op: d.op, danger: d.danger === "high" ? "high" : "normal", undo: d.undo === "reversible" ? "reversible" : "final", replaces: Boolean(d.replaces) }))
    .sort((a, b) => Number(a.undo === "final") - Number(b.undo === "final") || Number(a.danger === "high") - Number(b.danger === "high") || a.name.localeCompare(b.name));
}

const asPanel = (p: PanelDescriptor): ServicePanel | null => {
  const kind = PANEL_KINDS.find((k) => k === p.kind);
  const read = EXTENSIONS.find((d) => d.runtime === p.runtime && d.name === p.read);
  return kind && read ? { id: p.id, title: p.title, kind, readOp: read.op } : null;
};

/** 面板的声明（按 id）；认不得的种类没有 */
export function panelOf(id: string): ServicePanel | null {
  const p = PANELS.find((x) => x.id === id);
  return p ? asPanel(p) : null;
}

/** 服务详情的扩展面板：后端能力描述符的 panels 里列的，且前端认得它的种类 */
export function servicePanels(s: Service): ServicePanel[] {
  return (s.capabilities?.panels ?? []).map(panelOf).filter((p): p is ServicePanel => p !== null);
}

/** 面板读的能力：capabilities.ext 里填充它的那个扩展读 */
export function panelRead(s: Service, id: string): { ok: boolean; reason: string } {
  const read = PANELS.find((x) => x.id === id)?.read;
  const sup = read ? s.capabilities?.ext[read] : undefined;
  return sup ?? { ok: false, reason: "" };
}
