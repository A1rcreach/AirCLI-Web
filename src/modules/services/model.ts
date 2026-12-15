import type { BadgeTone } from "../../components/base/Badge";
import type { Locale } from "../../i18n/locale";
import { PHASES, type Action, type Candidate, type Phase, type ProcessInfo, type RuntimeRef, type RuntimeStatus, type Sample, type Service, type Support, type Workload } from "./source";

/** 列表自动重读的间隔（毫秒）：相位变化在这个节奏里看到 */
export const LIST_POLL_MS = 5_000;
/** 跟随日志时按游标读新行的间隔（毫秒） */
export const LOG_FOLLOW_MS = 1_000;
/** 资源采样间隔（毫秒）与内存里保留的时长 */
export const STATS_POLL_MS = 2_000;
export const STATS_WINDOW_MS = 5 * 60_000;
/** 扩展面板里表格与键值（进程、Pod、HPA……）的重读间隔 */
export const PANEL_POLL_MS = 5_000;
/** service.logs 单次最多返回的行数（后端上限） */
export const LOG_MAX_LINES = 2000;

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
  const phase = list(raw.phase).filter((p): p is Phase => (PHASES as readonly string[]).includes(p));
  if (phase.length) out.phase = [...new Set(phase)];
  const runtime = list(raw.runtime);
  if (runtime.length) out.runtime = [...new Set(runtime)];
  return out;
}

export function filterServices(services: readonly Service[], search: ServiceSearch): Service[] {
  const q = search.q?.toLowerCase();
  return services
    .filter((s) => !q || [s.name, s.kind, refName(s.ref), s.runtime, s.note, s.docker?.image ?? "", ...(s.kube?.images ?? [])].some((x) => x.toLowerCase().includes(q)))
    .filter((s) => !search.phase?.length || search.phase.includes(s.phase))
    .filter((s) => !search.runtime?.length || search.runtime.includes(s.runtime))
    .sort((a, b) => PHASE_ORDER[a.phase] - PHASE_ORDER[b.phase] || a.name.localeCompare(b.name));
}

/** 列表排序：要人处理的在上（失败、降级），然后是运行中的，停着的在下 */
const PHASE_ORDER: Record<Phase, number> = { failed: 0, degraded: 1, unknown: 2, starting: 3, stopping: 4, paused: 5, running: 6, stopped: 7, absent: 8 };

export function phaseTone(phase: Phase): BadgeTone {
  switch (phase) {
    case "running":
      return "success";
    case "starting":
    case "stopping":
      return "info";
    case "degraded":
    case "paused":
      return "warning";
    case "failed":
      return "danger";
    default:
      return "neutral";
  }
}

/** 圆点用的颜色变量（与徽标同一组语义色） */
export function phaseColor(phase: Phase): string {
  const tone = phaseTone(phase);
  return tone === "neutral" ? "var(--color-text-tertiary)" : `var(--color-${tone})`;
}

/** 正在变化或在跑的相位：圆点带扩散动画 */
export const isLive = (phase: Phase): boolean => phase === "running" || phase === "starting" || phase === "stopping";

export function phaseCounts(services: readonly Service[]): Map<Phase, number> {
  const counts = new Map<Phase, number>();
  for (const s of services) counts.set(s.phase, (counts.get(s.phase) ?? 0) + 1);
  return counts;
}

/** 偏离期望：已安装的服务，期望运行却停着或失败，或期望停止却在跑（降级仍算在跑） */
export function isDrifted(s: Service): boolean {
  if (!s.installed || !s.desired) return false;
  if (s.desired.state === "running") return s.phase === "stopped" || s.phase === "failed";
  if (s.desired.state === "stopped") return s.phase === "running" || s.phase === "degraded" || s.phase === "starting";
  return false;
}

const RUNTIME_ORDER = ["systemd", "docker", "kube"];

/** 运行时类别：按 runtime.list 的探测结果，没装的（not_installed）整类不出现；systemd 在前 */
export function installedRuntimes(status: Readonly<Record<string, RuntimeStatus>>): string[] {
  const rank = (k: string) => (RUNTIME_ORDER.includes(k) ? RUNTIME_ORDER.indexOf(k) : RUNTIME_ORDER.length);
  return Object.keys(status)
    .filter((k) => status[k]?.state !== "not_installed")
    .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

/** Docker 的 started_at（RFC 3339）换成 Unix 秒；没启动过的容器是零时间，返回 null */
export function dockerStarted(at: string): number | null {
  const ms = Date.parse(at);
  return Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : null;
}

/** 容器的端口映射，一条一行：127.0.0.1:3001→3000/tcp；没映射到主机的只写容器端口 */
export function dockerPort(p: { containerPort: number; proto: string; hostIp: string; hostPort: number }): string {
  return (p.hostPort ? (p.hostIp ? p.hostIp + ":" : "") + p.hostPort + "→" : "") + p.containerPort + "/" + p.proto;
}

/** 运行时对象的名字：systemd 是 unit 名，docker 是容器名，kube 是 namespace/kind/name */
export function refName(ref: RuntimeRef): string {
  return ref.unit || ref.container || (ref.workload ? [ref.workload.namespace, ref.workload.kind, ref.workload.name].join("/") : "");
}

/** 候选的对象名：unit 名、容器名、namespace/kind/name；进程是它的 PID（进程候选没有运行时引用） */
export function candidateObject(c: Candidate): string {
  return c.process ? String(c.process.pid) : refName(c.ref);
}

/** 候选在地址里的写法：来源 + 对象名 */
export function candidateMatches(c: Candidate, source: string | undefined, ref: string | undefined): boolean {
  return c.source === source && candidateObject(c) === ref;
}

/** 进程的命令行：和后端写进服务契约的一样，程序取绝对路径，参数照原样 */
export const commandLine = (p: ProcessInfo): string => [p.exe, ...p.argv.slice(1)].join(" ");

/** 收养计划里认得的步骤意图（后端 service.adopt 回答的 steps）：写进 services.adopt.intent.<意图> 的文案；别的意图原样显示 */
export const ADOPT_INTENTS = ["service.register", "unit.dropin.apply", "service.enable", "process.stop", "service.start"] as const;

/** 进程已运行的时间：最大的两个单位（“3 天 4 小时”“5 分 12 秒”） */
export function formatAge(locale: Locale, seconds: number): string {
  const units: [Intl.NumberFormatOptions["unit"], number][] = [["day", 86400], ["hour", 3600], ["minute", 60], ["second", 1]];
  const parts: string[] = [];
  let rest = Math.max(0, Math.floor(seconds));
  for (const [unit, size] of units) {
    const n = Math.floor(rest / size);
    rest -= n * size;
    if (n > 0 && parts.length < 2) parts.push(new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: "short" }).format(n));
    else if (parts.length) break;
  }
  return parts.join(" ") || new Intl.NumberFormat(locale, { style: "unit", unit: "second", unitDisplay: "short" }).format(0);
}

/**
 * 新建服务表单里的启动命令：空白分隔，单引号或双引号里的空白不分隔（引号本身不进参数），反斜杠转义下一个字符。
 * 空的（或引号没配对）是 null；其余校验（argv[0] 的路径、参数里的秘密）以服务端为准。
 */
export function parseCommandLine(text: string): string[] | null {
  const argv: string[] = [];
  let cur = "";
  let started = false;
  let quote: string | null = null;
  for (let i = 0; i < text.length; i++) {
    const c = text.charAt(i);
    if (quote) {
      if (c === quote) quote = null;
      else if (c === "\\" && quote === '"' && i + 1 < text.length) cur += text.charAt(++i);
      else cur += c;
    } else if (c === '"' || c === "'") {
      quote = c;
      started = true;
    } else if (c === "\\" && i + 1 < text.length) {
      cur += text.charAt(++i);
      started = true;
    } else if (/\s/.test(c)) {
      if (started) argv.push(cur);
      cur = "";
      started = false;
    } else {
      cur += c;
      started = true;
    }
  }
  if (quote) return null;
  if (started) argv.push(cur);
  return argv.length ? argv : null;
}

/** 新建服务表单里的端口：逗号或空白分隔的 1–65535，重复的合并；写错了是 null，空串是空表 */
export function parsePorts(text: string): number[] | null {
  const parts = text.split(/[\s,]+/).filter(Boolean);
  const ports: number[] = [];
  for (const p of parts) {
    const n = Number(p);
    if (!/^\d+$/.test(p) || n < 1 || n > 65535) return null;
    if (!ports.includes(n)) ports.push(n);
  }
  return ports;
}

/** 服务名（后端 validate.ServiceName 的规则，airctl 开头保留）：表单即时提示，最终以服务端为准 */
export function serviceNameProblem(name: string): "format" | "reserved" | null {
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(name)) return "format";
  if (name === "airctl" || name.startsWith("airctl-")) return "reserved";
  return null;
}

/** 把任意名字改成合法的服务名：小写，非法字符换成连字符；改不成就是空 */
function sanitizeName(raw: string): string {
  const name = raw.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 63);
  return name && !serviceNameProblem(name) ? name : "";
}

/** 收养容器时建议的服务名：同名的 docker 服务已在就是它（容器重建后换绑），否则把容器名改成合法的服务名 */
export function suggestedName(container: string, services: readonly Service[]): string {
  return services.find((s) => s.runtime === "docker" && s.ref.container === container)?.name ?? sanitizeName(container);
}

/** 收养工作负载时建议的服务名：同一个工作负载的 kube 服务已在就是它（工作负载重建后换绑），否则把工作负载名改成合法的服务名 */
export function suggestedWorkloadName(w: Workload, services: readonly Service[]): string {
  const same = (x: Workload | null) => x?.namespace === w.namespace && x.kind === w.kind && x.name === w.name;
  return services.find((s) => s.runtime === "kube" && same(s.ref.workload))?.name ?? sanitizeName(w.name);
}

/** 收养进程时建议的服务名：程序文件名改成合法的服务名 */
export function suggestedProcessName(p: ProcessInfo): string {
  return sanitizeName(p.exe.split("/").at(-1) ?? "");
}

/** 运行时探测状态的语气 */
export function runtimeTone(state: string): BadgeTone {
  return state === "ready" ? "success" : state === "stopped" ? "warning" : state === "unreachable" ? "danger" : "neutral";
}

/**
 * 开机启动：docker 是重启策略（不是 no 就是开）；systemd 的 unit_file_state 为 enabled* 时是开，disabled 是关；
 * static、masked、generated 等没有开关可言，返回 null（两个按钮都按能力描述符走）。
 */
export function bootEnabled(s: Service): boolean | null {
  if (s.docker) return s.docker.restart !== "no";
  const state = s.systemd?.unitFileState ?? "";
  if (state.startsWith("enabled")) return true;
  if (state === "disabled") return false;
  return null;
}

/** 动作能不能做：只看后端能力描述符；没有描述符（守护进程问不到）时都不能做，原因用相位的原因 */
export function actionSupport(s: Service, action: Action, noCaps: string): Support {
  if (!s.capabilities) return { ok: false, reason: s.reason || noCaps };
  return s.capabilities.ops[action] ?? { ok: false, reason: noCaps };
}

export function readSupport(s: Service, read: "logs" | "logs.follow" | "stats", noCaps: string): Support {
  if (!s.capabilities) return { ok: false, reason: s.reason || noCaps };
  return s.capabilities.read[read] ?? { ok: false, reason: noCaps };
}

/** 资源采样加上本地收到的时间（毫秒）：CPU 用量按相邻两次的差算 */
export interface TimedSample {
  sample: Sample;
  receivedAt: number;
}

/**
 * CPU 占用（一个核 = 100%）：运行时给了当前用量（cpuRate，纳核，kube）就直接用它；
 * 否则按累计时间（cpuNs）在相邻两次采样之间算，计数不可用（-1）或时间没走时为 null
 */
export function cpuPercent(prev: TimedSample | undefined, next: TimedSample): number | null {
  if (next.sample.cpuRate >= 0) return next.sample.cpuRate / 1e7;
  if (!prev || prev.sample.cpuNs < 0 || next.sample.cpuNs < 0) return null;
  const dt = next.receivedAt - prev.receivedAt;
  const used = next.sample.cpuNs - prev.sample.cpuNs;
  if (dt <= 0 || used < 0) return null;
  return (used / 1e6 / dt) * 100;
}

/** 累计计数的速率（每秒）；不可用时为 null */
export function ratePerSecond(prev: TimedSample | undefined, next: TimedSample, pick: (s: Sample) => number): number | null {
  if (!prev) return null;
  const a = pick(prev.sample);
  const b = pick(next.sample);
  const dt = (next.receivedAt - prev.receivedAt) / 1000;
  if (a < 0 || b < 0 || dt <= 0 || b < a) return null;
  return (b - a) / dt;
}

/** 日志的正则搜索：写错的正则当作普通文字找（不报错打断输入） */
export function logMatcher(pattern: string): ((text: string) => boolean) | null {
  if (!pattern) return null;
  try {
    const re = new RegExp(pattern, "i");
    return (text) => re.test(text);
  } catch {
    const needle = pattern.toLowerCase();
    return (text) => text.toLowerCase().includes(needle);
  }
}

/** 日志页的搜索参数：since（Unix 秒）是深链用的起点（CLI、通知里的“从这一刻看日志”） */
export function parseLogSearch(raw: Record<string, unknown>): { since?: number } {
  const since = typeof raw.since === "number" ? raw.since : typeof raw.since === "string" ? Number(raw.since) : NaN;
  return Number.isInteger(since) && since > 0 ? { since } : {};
}

/** 时间范围（日志工具条）：秒 */
export const LOG_RANGES = [["10m", 600], ["1h", 3600], ["4h", 14_400], ["1d", 86_400]] as const;
export type LogRange = (typeof LOG_RANGES)[number][0];

export type AdoptStep = "object" | "service" | "preview";
export const ADOPT_STEPS: readonly AdoptStep[] = ["object", "service", "preview"];

/** /services/adopt 的搜索参数：候选来源（unit / container / process）与对象名（进程是 PID）、目标服务名、类型（容器和进程要选）、环境变量名（进程）、步骤（刷新、后退都回到同一步） */
export interface AdoptSearch {
  source?: string;
  ref?: string;
  target?: string;
  kind?: string;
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
  out.kind = str(raw.kind);
  const env = list(raw.env);
  if (env.length) out.env = [...new Set(env)];
  const step = str(raw.step);
  if (step && (ADOPT_STEPS as readonly string[]).includes(step)) out.step = step as AdoptStep;
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)) as AdoptSearch;
}

/** 收养 unit 的目标：已创建、还没安装的 managed 服务（后端要求，名字和类型取自它）；容器不需要先创建 */
export const adoptTargets = (services: readonly Service[]) => services.filter((s) => s.origin === "managed" && !s.installed);

/** 运行时专属面板（/services/$name/x/$panel）：现在只有 systemd 的 unit */
export const RUNTIME_PANELS: Record<string, readonly string[]> = { systemd: ["systemd.unit"] };

/** 相位环的弧段：每段长度按数量，段间留 gap */
export function ringArcs(counts: ReadonlyMap<Phase, number>, total: number, circumference: number, gap: number): { phase: Phase; len: number; at: number }[] {
  const arcs: { phase: Phase; len: number; at: number }[] = [];
  let at = 0;
  for (const phase of PHASES) {
    const n = counts.get(phase);
    if (!n) continue;
    const len = (n / total) * circumference;
    arcs.push({ phase, len: Math.max(0, len - gap), at });
    at += len;
  }
  return arcs;
}
