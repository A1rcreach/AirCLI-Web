import { useState } from "react";
import { checkParam, initialParams, type ExtArgs, type ExtParam, type ParamCheck, type ParamValue } from "./ext";

/** 一张扩展参数表单的状态：填的值、碰过的字段、逐项检查结果、要发的参数（不合格的项不在里面）与第一个问题 */
export interface ExtFormState {
  values: Readonly<Record<string, ParamValue>>;
  touched: ReadonlySet<string>;
  checked: readonly ParamCheck[];
  args: ExtArgs;
  problem: ParamCheck["problem"];
  set: (name: string, v: ParamValue) => void;
  /** 按契约默认值或现状（current）重新开始 */
  reset: (current?: Readonly<Record<string, unknown>>) => void;
}

/** 契约参数表单的状态（服务扩展与运行时扩展共用）：值、检查、要发的参数都只按契约 params 算 */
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

