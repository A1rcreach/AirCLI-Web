import { extensions, panels } from "../../contract/contract";
import { PANEL_READERS } from "./panels";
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
  /** 运行时.名字：文案和参数表单按它认（名字只在运行时内唯一） */
  key: string;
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
export type ParamField =
  | { key: string; kind: "text"; mono?: boolean }
  | { key: string; kind: "flag" }
  /** 整数，页面按 min..max 检查（后端也检查）；default 取服务当前的值 */
  | { key: string; kind: "number"; min: number; max: number; from?: "replicas" }
  /** 从工作负载的修订历史里选一个修订号（不含当前的） */
  | { key: string; kind: "revision" };
const FORCE: ParamField = { key: "force", kind: "flag" };
/** 表单按 runtime.name 认；scale 的 1–1000 是后端的范围（缩到 0 用停止），rollout.undo 的修订号从 history 读来选 */
export const EXT_PARAMS: Readonly<Record<string, readonly ParamField[]>> = {
  "docker.kill": [{ key: "signal", kind: "text", mono: true }],
  "docker.remove": [FORCE],
  "docker.purge": [FORCE],
  "docker.recreate": [{ key: "image", kind: "text", mono: true }],
  "kube.scale": [{ key: "replicas", kind: "number", min: 1, max: 1000, from: "replicas" }],
  "kube.rollout.undo": [{ key: "revision", kind: "revision" }],
};
/** 有文案（services.ext.<运行时>.<名字> 一组）的扩展；别的扩展用它声明的名字 */
export const EXT_LABELED = ["docker.pause", "docker.unpause", "docker.kill", "docker.logs.clear", "docker.remove", "docker.purge", "docker.recreate", "kube.scale", "kube.rollout.undo"] as const;

/** 前端认得的面板种类（后端只声明种类，前端不认运行时）；别的种类先不出现 */
export const PANEL_KINDS = ["table", "kv", "logs"] as const;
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
    .map((d): ExtAction => ({ name: d.name, key: d.runtime + "." + d.name, op: d.op, danger: d.danger === "high" ? "high" : "normal", undo: d.undo === "reversible" ? "reversible" : "final", replaces: Boolean(d.replaces) }))
    .sort((a, b) => Number(a.undo === "final") - Number(b.undo === "final") || Number(a.danger === "high") - Number(b.danger === "high") || a.name.localeCompare(b.name));
}

const asPanel = (p: PanelDescriptor): ServicePanel | null => {
  const kind = PANEL_KINDS.find((k) => k === p.kind);
  const read = EXTENSIONS.find((d) => d.runtime === p.runtime && d.name === p.read);
  return kind && read && read.op in PANEL_READERS ? { id: p.id, title: p.title, kind, readOp: read.op } : null;
};

/** 面板的声明（按 id）；认不得的种类没有 */
export function panelOf(id: string): ServicePanel | null {
  const p = PANELS.find((x) => x.id === id);
  return p ? asPanel(p) : null;
}

/** 服务详情的扩展面板：后端能力描述符的 panels 里列的，且前端认得它的种类、也认得它的读的结果（panels.ts） */
export function servicePanels(s: Service): ServicePanel[] {
  return (s.capabilities?.panels ?? []).map(panelOf).filter((p): p is ServicePanel => p !== null);
}

/** 面板读的能力：capabilities.ext 里填充它的那个扩展读 */
export function panelRead(s: Service, id: string): { ok: boolean; reason: string } {
  const read = PANELS.find((x) => x.id === id)?.read;
  const sup = read ? s.capabilities?.ext[read] : undefined;
  return sup ?? { ok: false, reason: "" };
}
