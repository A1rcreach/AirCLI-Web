import { useState } from "react";
import { checkParam, initialParams, type ExtArgs, type ExtParam, type ParamCheck, type ParamValue } from "./ext-contract";

export interface ExtFormState {
  values: Readonly<Record<string, ParamValue>>;
  touched: ReadonlySet<string>;
  checked: readonly ParamCheck[];
  args: ExtArgs;
  problem: ParamCheck["problem"];
  set: (name: string, v: ParamValue) => void;
  reset: (current?: Readonly<Record<string, unknown>>) => void;
}

export function useExtForm(params: readonly ExtParam[], current: Readonly<Record<string, unknown>> = {}): ExtFormState {
  const [values, setValues] = useState<Record<string, ParamValue>>(() => initialParams(params, current));
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const checked = params.map((p) => checkParam(p, values[p.name]));
  const args: ExtArgs = Object.fromEntries(params.flatMap((p, i) => (checked[i]?.send === undefined ? [] : [[p.name, checked[i].send]])));
  return {
    values,
    touched,
    checked,
    args,
    problem: checked.find((c) => c.problem)?.problem,
    set: (name, v) => (setValues((prev) => ({ ...prev, [name]: v })), setTouched((prev) => new Set(prev).add(name))),
    reset: (now = current) => (setValues(initialParams(params, now)), setTouched(new Set())),
  };
}
