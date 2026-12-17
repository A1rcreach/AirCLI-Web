import type { BadgeTone } from "../../components/base/Badge";
import type { ServiceCreateParams, ServiceTemplate } from "../../contract/contract";
import { PHASES, type Action, type Candidate, type Phase, type ProcessInfo, type RuntimeRef, type Sample, type Service, type Support, type Workload } from "./source";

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
    .filter((s) => !q || [s.name, s.home, s.group, refName(s.ref), s.runtime, s.note, s.docker?.image ?? "", ...(s.kube?.images ?? [])].some((x) => x.toLowerCase().includes(q)))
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

/** Docker 的 started_at（RFC 3339）换成 Unix 秒；没启动过的容器是零时间，返回 null */
export function dockerStarted(at: string): number | null {
  const ms = Date.parse(at);
  return Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : null;
}

/** 容器的端口映射，一条一行：127.0.0.1:3001→3000/tcp；没映射到主机的只写容器端口 */
export function dockerPort(p: { containerPort: number; proto: string; hostIp: string; hostPort: number }): string {
  return (p.hostPort ? (p.hostIp ? p.hostIp + ":" : "") + p.hostPort + "→" : "") + p.containerPort + "/" + p.proto;
}

/** 运行时对象的名字：systemd 是 unit 名，docker 是容器名（compose 项目是项目名），kube 是 namespace/kind/name */
export function refName(ref: RuntimeRef): string {
  return ref.unit || ref.container || ref.project || (ref.workload ? [ref.workload.namespace, ref.workload.kind, ref.workload.name].join("/") : "");
}

/** 候选的对象名：unit 名、容器名、namespace/kind/name；进程是它的 PID（进程候选没有运行时引用） */
export function candidateObject(c: Candidate): string {
  return c.process ? String(c.process.pid) : refName(c.ref);
}

/** 自动发现登记、还没被管理员接管的服务：仅观测（行为监控关闭），对象消失过了宽限期就被回收；用它的名字收养就是接管 */
export const isAutoObserved = (s: Pick<Service, "auto" | "pinned">): boolean => s.auto && !s.pinned;

/** 自动发现登记的 Docker 服务在收养向导里的对象（compose 项目或容器）；接管就是用它的名字重新收养 */
export function takeOverSearch(s: Pick<Service, "name" | "ref">): { source: string; ref: string; target: string; step: AdoptStep } {
  const compose = s.ref.project !== "" && s.ref.container === "";
  return { source: compose ? "compose" : "container", ref: compose ? s.ref.project : s.ref.container, target: s.name, step: "service" };
}

/** 服务目录的位置：根 / 分组（没有服务目录的服务为空） */
export const placementText = (s: Pick<Service, "home" | "group">): string => [s.home, s.group].filter(Boolean).join(" / ");

/** 可以收养的候选：没被挡住、也还没有服务认领 */
export const openCandidates = (all: readonly Candidate[]): Candidate[] => all.filter((c) => !c.blocked && !c.service);

/**
 * 候选不能选的原因（空串是能选）：后端挡住的写后端的原因；已被服务认领的 unit 不能再收养（它已经属于那个服务），
 * 已被认领的容器、compose 项目与工作负载能选，但只能用认领它的服务名（接管或换绑，见收养向导）
 */
export function candidateBlock(c: Candidate, claimedUnit: (service: string) => string): string {
  if (c.blocked) return c.blocked;
  return c.service && c.source === "unit" ? claimedUnit(c.service) : "";
}

/** 候选在地址里的写法：来源 + 对象名 */
export function candidateMatches(c: Candidate, source: string | undefined, ref: string | undefined): boolean {
  return c.source === source && candidateObject(c) === ref;
}

/** 进程的命令行：和后端写进服务契约的一样，程序取绝对路径，参数照原样 */
export const commandLine = (p: ProcessInfo): string => [p.exe, ...p.argv.slice(1)].join(" ");

/** 收养计划里认得的步骤意图（后端 service.adopt 回答的 steps）：写进 services.adopt.intent.<意图> 的文案；别的意图原样显示 */
export const ADOPT_INTENTS = ["service.register", "unit.dropin.apply", "service.enable", "process.stop", "service.start"] as const;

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

/** 收养容器或 compose 项目时建议的服务名：管着同名容器（或同名项目）的 docker 服务已在就是它（重建后换绑），否则把对象名改成合法的服务名 */
export function suggestedName(ref: RuntimeRef, services: readonly Service[]): string {
  return services.find((s) => s.runtime === "docker" && s.ref.container === ref.container && s.ref.project === ref.project)?.name ?? sanitizeName(refName(ref));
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

/** 动作能不能做：只看后端能力描述符；没有描述符（主机代理问不到）时都不能做，原因用相位的原因 */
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
  if (step && (ADOPT_STEPS as readonly string[]).includes(step)) out.step = step as AdoptStep;
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)) as AdoptSearch;
}

/** 收养 unit 的目标：已创建、还没安装的 managed 服务（后端要求，名字和服务目录取自它）；容器不需要先创建 */
export const adoptTargets = (services: readonly Service[]) => services.filter((s) => s.origin === "managed" && !s.installed);

/** 按模板新建时改的部分：名字、服务目录的位置、每个端口的主机端口（文本）、每个挂载的来源（相对服务目录） */
export interface TemplateEdit {
  name: string;
  /** 服务目录的位置：受管服务根与分组 */
  home: string;
  group: string;
  ports: readonly string[];
  mounts: readonly string[];
}

/** 主机端口：1…65535 的整数 */
export const validPort = (v: string): boolean => /^\d+$/.test(v.trim()) && Number(v) >= 1 && Number(v) <= 65535;

/**
 * 模板契约换上名字、主机端口与挂载来源；有一项不合格（端口不是 1…65535、挂载来源为空）时为 null。
 * 其余（镜像、命令、容器端口、挂载点、重启策略、期望状态、监控）照模板。
 */
const defaultMonitor = (): ServiceCreateParams["monitor"] => ({ paths: [], external_deps: [], collect: { enabled: false, metrics: [] }, alerts: [] });

export function templateSpec(t: ServiceTemplate, edit: TemplateEdit): ServiceCreateParams | null {
  const dk = t.spec.runtime.docker;
  // 不写 home / group 时交给后端：home 落进默认根
  const place = { home: edit.home || undefined, group: edit.group || undefined };
  if (!dk) return { ...t.spec, name: edit.name, ...place, monitor: defaultMonitor() };
  const ports = dk.ports ?? [];
  const mounts = dk.mounts ?? [];
  if (ports.some((_, i) => !validPort(edit.ports[i] ?? "")) || mounts.some((_, i) => !(edit.mounts[i] ?? "").trim())) return null;
  const hostPorts = ports.map((_, i) => Number(edit.ports[i]));
  return {
    ...t.spec,
    name: edit.name,
    ...place,
    monitor: defaultMonitor(),
    runtime: { ...t.spec.runtime, docker: { ...dk, ports: ports.map((p, i) => ({ ...p, host: hostPorts[i] ?? p.host })), mounts: mounts.map((m, i) => ({ ...m, source: (edit.mounts[i] ?? m.source).trim() })) } },
  };
}

/** 两段文本逐行对比的一行：same 两边都有，del 只在旧的里，add 只在新的里 */
export interface DiffLine {
  kind: "same" | "del" | "add";
  text: string;
}

/**
 * 逐行对比（compose 文件的版本对比）：先去掉相同的头尾，中间按最长公共子序列对齐；
 * 中间太大（行数乘积超过 400 万）时整段记为删除加新增，不在浏览器里做平方级的计算。
 */
export function lineDiff(before: string, after: string): DiffLine[] {
  const a = before.split("\n");
  const b = after.split("\n");
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const midA = a.slice(head, a.length - tail);
  const midB = b.slice(head, b.length - tail);
  const same = (text: string): DiffLine => ({ kind: "same", text });
  const out: DiffLine[] = a.slice(0, head).map(same);
  if (midA.length * midB.length > 4_000_000) {
    out.push(...midA.map((text): DiffLine => ({ kind: "del", text })), ...midB.map((text): DiffLine => ({ kind: "add", text })));
  } else {
    const n = midA.length;
    const m = midB.length;
    // lcs[i*(m+1)+j]：midA[i..] 与 midB[j..] 的最长公共行数
    const w = m + 1;
    const lcs = new Uint32Array((n + 1) * w);
    const at = (i: number, j: number) => lcs[i * w + j] ?? 0;
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) lcs[i * w + j] = midA[i] === midB[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
    let i = 0;
    let j = 0;
    while (i < n || j < m) {
      const x = midA[i] ?? "";
      const y = midB[j] ?? "";
      if (i < n && j < m && x === y) {
        out.push(same(x));
        i++;
        j++;
      } else if (j < m && (i === n || at(i, j + 1) >= at(i + 1, j))) {
        out.push({ kind: "add", text: y });
        j++;
      } else {
        out.push({ kind: "del", text: x });
        i++;
      }
    }
  }
  out.push(...a.slice(a.length - tail).map(same));
  return out;
}

/** compose 合并日志一行的成员前缀（"<容器> | 原文"）；没有前缀的行返回 null */
export function splitMember(text: string): { member: string; rest: string } | null {
  const m = /^([A-Za-z0-9][A-Za-z0-9_.-]*) \| /.exec(text);
  return m && m[1] ? { member: m[1], rest: text.slice(m[0].length) } : null;
}

/** 成员的色相：按成员在项目里的顺序均匀分布在色环上（不认识的成员按名字散列），同一成员总是同一颜色 */
export function memberHue(member: string, members: readonly string[]): number {
  const i = members.indexOf(member);
  if (i >= 0) return Math.round((i * 360) / Math.max(1, members.length) + 200) % 360;
  let h = 0;
  for (const ch of member) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

/** 前端自己的详情页签（/services/$name/x/$panel，读的不是扩展面板）：systemd 的 unit；compose 项目的文件；单个容器的备份 */
export const FRONT_PANELS = ["systemd.unit", "compose.files", "docker.backup"] as const;
export type FrontPanel = (typeof FRONT_PANELS)[number];

/** 这个服务有哪些前端页签：按运行时和引用（compose 项目没有备份，后端只备份单个容器） */
export function frontPanels(s: Pick<Service, "runtime" | "ref">): FrontPanel[] {
  if (s.runtime === "systemd") return ["systemd.unit"];
  if (s.runtime === "docker") return s.ref.project ? ["compose.files"] : ["docker.backup"];
  return [];
}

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
