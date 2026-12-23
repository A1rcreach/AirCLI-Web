import { extensions, type Danger, type ExtScope, type Undo } from "../../../contract/contract";
import type { OpName } from "../../../control";

export type ExtensionDescriptor = (typeof extensions)[number];
const EXTENSIONS: readonly ExtensionDescriptor[] = extensions;

export interface ParamFrom {
  read: string;
  list: string;
  field: string;
}

export interface ExtParam {
  name: string;
  kind: "string" | "bool" | "int" | "enum" | "secret_ref" | "list";
  required: boolean;
  values?: readonly string[];
  default?: string | boolean | number;
  min?: number;
  max?: number;
  from?: ParamFrom;
}

export interface ExtAction {
  name: string;
  key: string;
  op: OpName;
  danger: Danger;
  undo: Undo;
  replaces: boolean;
  params: readonly ExtParam[];
}

export type ExtArgs = Readonly<Record<string, string | boolean | number | readonly string[]>>;
export type ParamValue = string | boolean | readonly string[];
export type ParamCheck = { send?: string | boolean | number | readonly string[]; problem?: "required" | "int" | "min" | "max" | "enum" };

export function initialParams(params: readonly ExtParam[], current: Readonly<Record<string, unknown>> = {}): Record<string, ParamValue> {
  return Object.fromEntries(
    params.map((p) => {
      const now = current[p.name];
      if (p.kind === "list") return [p.name, Array.isArray(now) ? now.filter((x): x is string => typeof x === "string") : []];
      const seed = p.default ?? (typeof now === "number" || typeof now === "string" || typeof now === "boolean" ? now : undefined);
      return [p.name, p.kind === "bool" ? seed === true : seed === undefined ? "" : String(seed)];
    }),
  );
}

export function paramSourceOp(runtime: string, p: ExtParam): OpName | null {
  if (!p.from) return null;
  const read = p.from.read;
  return EXTENSIONS.find((d) => d.runtime === runtime && d.name === read && d.effect === "read")?.op ?? null;
}

export function pickOptions(result: unknown, from: ParamFrom): string[] {
  const list = (result as Record<string, unknown> | null)?.[from.list];
  if (!Array.isArray(list)) return [];
  const out = list
    .map((item) => (item as Record<string, unknown> | null)?.[from.field])
    .filter((v): v is string | number => typeof v === "string" || typeof v === "number")
    .map(String);
  return [...new Set(out)];
}

export function checkParam(p: ExtParam, v: ParamValue | undefined): ParamCheck {
  if (p.kind === "list") {
    const items = Array.isArray(v) ? v.map((x) => x.trim()).filter(Boolean) : [];
    return items.length ? { send: items } : p.required ? { problem: "required" } : {};
  }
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

export function writeExtensions(runtime: string, scope: ExtScope): ExtAction[] {
  return EXTENSIONS.filter((d) => d.runtime === runtime && d.scope === scope && d.effect === "write" && !("session" in d && d.session))
    .map((d): ExtAction => ({
      name: d.name,
      key: d.runtime + "." + d.name,
      op: d.op as OpName,
      danger: ("danger" in d && d.danger === "high" ? "high" : "normal") satisfies Danger,
      undo: ("undo" in d && d.undo === "reversible" ? "reversible" : "final") satisfies Undo,
      replaces: Boolean("replaces" in d && d.replaces),
      params: d.params,
    }))
    .sort((a, b) => Number(a.undo === "final") - Number(b.undo === "final") || Number(a.danger === "high") - Number(b.danger === "high") || a.name.localeCompare(b.name));
}

export function extensionOf(runtime: string, name: string): ExtensionDescriptor | undefined {
  return EXTENSIONS.find((d) => d.runtime === runtime && d.name === name);
}
