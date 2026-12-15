import { extensions, panels } from "../../contract/contract";
import { PANEL_READERS } from "./panels";
import type { Service } from "./source";
import type { OpName } from "../../control";

/** 契约里一条扩展操作的声明（contract.ts 的 extensions）：运行时专有的操作，名字、读写、危险级别、撤销方式都由后端声明 */
interface ExtensionDescriptor {
  readonly op: OpName;
  readonly runtime: string;
  readonly name: string;
  readonly scope: string;
  readonly effect: string;
  readonly danger?: string;
  readonly undo?: string;
  readonly panel?: string;
  readonly replaces?: boolean;
  readonly params: readonly ExtParam[];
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

/** 扩展的一个参数（契约 extensions[].params）：表单按它生成，前端不认具体的扩展 */
export interface ExtParam {
  name: string;
  /** string 文本；bool 开关；int 整数；enum 从 values 里选；secret_ref 秘密的引用名（不是秘密本身） */
  kind: "string" | "bool" | "int" | "enum" | "secret_ref";
  required: boolean;
  /** enum 的可选值 */
  values?: readonly string[];
  default?: string | boolean | number;
  /** int 的下限与上限 */
  min?: number;
  max?: number;
  /** 可选值来自同一运行时的一个扩展读：读 read，取结果里 list 数组每一项的 field（如 rollout.undo 的 revision 来自 history 的 revisions[].revision） */
  from?: ParamFrom;
}

export interface ParamFrom {
  read: string;
  list: string;
  field: string;
}

/** 服务详情里的一个扩展写动作：能不能做看 capabilities.ext[name]，确认档位看权限快照里 op 的档位 */
export interface ExtAction {
  name: string;
  /** 运行时.名字：文案按它找（名字只在运行时内唯一） */
  key: string;
  op: OpName;
  /** high：管理员专属、长按确认 */
  danger: "normal" | "high";
  /** final：不可撤销；replaces：换掉了对象（服务的身份跟着变） */
  undo: "reversible" | "final";
  replaces: boolean;
  /** 契约声明的参数；没有参数的点一下（按确认档位确认）就做，有参数的先在对话框里填 */
  params: readonly ExtParam[];
}

/** 表单里一个参数填的值：开关是布尔，别的都是文本（int 也先是文本） */
export type ParamValue = string | boolean;

/**
 * 表单打开时的初值：契约给了 default 就用它；没有时取服务现状里同名的值（current，即运行时的原生报告，如 kube 的 replicas），
 * 这样“缩放”从现在的副本数开始改；都没有时 bool 关、别的空。
 */
export function initialParams(params: readonly ExtParam[], current: Readonly<Record<string, unknown>> = {}): Record<string, ParamValue> {
  return Object.fromEntries(
    params.map((p) => {
      const now = current[p.name];
      const seed = p.default ?? (typeof now === "number" || typeof now === "string" || typeof now === "boolean" ? now : undefined);
      return [p.name, p.kind === "bool" ? seed === true : seed === undefined ? "" : String(seed)];
    }),
  );
}

/** 服务现状里可作参数初值的那份：运行时的原生报告（native.<运行时>），没有时为空 */
export function currentOf(s: Service): Readonly<Record<string, unknown>> {
  const native = s.runtime === "systemd" ? s.systemd : s.runtime === "docker" ? s.docker : s.runtime === "kube" ? s.kube : null;
  return native ? { ...native } : {};
}

/** 参数的可选值从哪个扩展读来：from.read 在同一运行时里对应的读 op；契约里找不到这个读时没有（表单退回手填） */
export function paramSourceOp(runtime: string, p: ExtParam): OpName | null {
  if (!p.from) return null;
  const read = p.from.read;
  return EXTENSIONS.find((d) => d.runtime === runtime && d.name === read && d.effect === "read")?.op ?? null;
}

/** 从扩展读的结果里按 from 取可选值：result[list][].field，去重、保持顺序 */
export function pickOptions(result: unknown, from: ParamFrom): string[] {
  const list = (result as Record<string, unknown> | null)?.[from.list];
  if (!Array.isArray(list)) return [];
  const out = list.map((item) => (item as Record<string, unknown> | null)?.[from.field]).filter((v): v is string | number => typeof v === "string" || typeof v === "number").map(String);
  return [...new Set(out)];
}

/** 一个参数填的值的检查结果：send 是要传的值（不传是 undefined），problem 是不能传的原因 */
export type ParamCheck = { send?: string | boolean | number; problem?: "required" | "int" | "min" | "max" | "enum" };

/**
 * 按契约检查并整理一个参数：非必填且空的、等于默认值的不传（后端自己补）；必填的总是传。
 * int 要是整数且在 min…max 之内（契约给了才查）；enum 要在 values 里。
 */
export function checkParam(p: ExtParam, v: ParamValue | undefined): ParamCheck {
  if (p.kind === "bool") {
    const on = v === true;
    return p.required || on !== (p.default === true) ? { send: on } : {};
  }
  const text = typeof v === "string" ? v.trim() : "";
  if (!text) return p.required ? { problem: "required" } : {};
  const sameAsDefault = !p.required && p.default !== undefined && text === String(p.default);
  switch (p.kind) {
    case "int": {
      const n = Number(text);
      if (!/^-?\d+$/.test(text)) return { problem: "int" };
      if (p.min !== undefined && n < p.min) return { problem: "min" };
      if (p.max !== undefined && n > p.max) return { problem: "max" };
      return sameAsDefault ? {} : { send: n };
    }
    case "enum":
      if (!p.values?.includes(text)) return { problem: "enum" };
      return sameAsDefault ? {} : { send: text };
    default:
      return sameAsDefault ? {} : { send: text };
  }
}

/** 前端认得的面板种类（后端只声明种类，前端不认运行时）；别的种类先不出现 */
export const PANEL_KINDS = ["table", "kv", "logs"] as const;
export type PanelKind = (typeof PANEL_KINDS)[number];

export interface ServicePanel {
  id: string;
  /** 标签标题的 i18n 键（后端声明） */
  title: string;
  kind: PanelKind;
  /** 填充它的扩展读 op */
  readOp: OpName;
}

/**
 * 服务现在能做的扩展写动作：后端能力描述符的 ext 里有的、契约声明为服务作用域的写。
 * 顺序：可撤销的在前，高危的在后，同级按名字。能力描述符里没有的（别的运行时的、只给 airctl 自己计划用的）不出现。
 */
export function extActions(s: Service): ExtAction[] {
  const ext = s.capabilities?.ext ?? {};
  return EXTENSIONS.filter((d) => d.runtime === s.runtime && d.scope === "service" && d.effect === "write" && d.name in ext)
    .map((d): ExtAction => ({ name: d.name, key: d.runtime + "." + d.name, op: d.op, danger: d.danger === "high" ? "high" : "normal", undo: d.undo === "reversible" ? "reversible" : "final", replaces: Boolean(d.replaces), params: d.params }))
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
