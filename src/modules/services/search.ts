import { includesLiteral } from "../../primitive/includes-literal";
/**
 * 服务域的地址搜索参数解析：只被路由的 validateSearch 静态引用，因此必须保持零运行时依赖
 * （不引入 source / model），避免把服务数据源拖进首屏入口。
 */

export const PHASES = ["running", "starting", "degraded", "paused", "stopping", "stopped", "failed", "absent", "unknown"] as const;
export type Phase = (typeof PHASES)[number];

export interface ServiceSearch {
  q?: string;
  phase?: Phase[];
  runtime?: string[];
}

const list = (v: unknown): string[] => (Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : []).filter((x): x is string => typeof x === "string" && x !== "");

export function parseServiceSearch(raw: Record<string, unknown>): ServiceSearch {
  const out: ServiceSearch = {};
  const q = typeof raw.q === "string" ? raw.q.trim() : "";
  if (q) out.q = q;
  const phase = list(raw.phase).filter((p): p is Phase => includesLiteral(PHASES, p));
  if (phase.length) out.phase = [...new Set(phase)];
  const runtime = list(raw.runtime);
  if (runtime.length) out.runtime = [...new Set(runtime)];
  return out;
}

/** 日志页的搜索参数：since（Unix 秒）是深链用的起点（CLI、通知里的“从这一刻看日志”） */
export function parseLogSearch(raw: Record<string, unknown>): { since?: number } {
  const since = typeof raw.since === "number" ? raw.since : typeof raw.since === "string" ? Number(raw.since) : NaN;
  return Number.isInteger(since) && since > 0 ? { since } : {};
}

export type AdoptStep = "object" | "service" | "preview";
export const ADOPT_STEPS: readonly AdoptStep[] = ["object", "service", "preview"];

/** /services/adopt 的搜索参数：候选来源（unit / container / compose / workload / process）与对象名（进程是 PID）、目标服务名、服务根与分组（只有进程收养新建服务时选）、环境变量名（进程）、步骤（刷新、后退都回到同一步） */
export interface AdoptSearch {
  source?: string;
  ref?: string;
  target?: string;
  home?: string;
  group?: string;
  /** 进程收养要带进服务契约的环境变量名 */
  env?: string[];
  step?: AdoptStep;
}

export function parseAdoptSearch(raw: Record<string, unknown>): AdoptSearch {
  const out: AdoptSearch = {};
  // 地址里的 4242 会被路由当成数字解析回来：PID、纯数字的服务名都要认
  const str = (v: unknown) => (typeof v === "number" ? String(v) : typeof v === "string" && v.trim() ? v.trim() : undefined);
  out.source = str(raw.source);
  out.ref = str(raw.ref);
  out.target = str(raw.target);
  out.home = str(raw.home);
  out.group = str(raw.group);
  const env = list(raw.env);
  if (env.length) out.env = [...new Set(env)];
  const step = str(raw.step);
  if (step && includesLiteral(ADOPT_STEPS, step)) out.step = step;
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)) as AdoptSearch;
}
