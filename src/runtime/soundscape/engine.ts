/**
 * 声景微反馈引擎：零外部音频文件，全部由 Web Audio API 实时合成。
 * - studio：参考 Arc 浏览器的短促、柔和脉冲（正弦 / 三角波基音 + 极短起音 + 指数衰减）；
 * - glass：清脆柔和的高频晶体短促泛音，专为旗舰玻璃主题提供轻盈触感；
 * - muted：静默预设，不发声。
 * 安全降级：jsdom、无 AudioContext、被浏览器自动播放策略拦截、任何合成异常，一律静默返回，绝不抛出未捕获异常。
 */

export type SoundCue = "tap" | "toggle" | "switch" | "pulse" | "success" | "warning" | "open" | "close";
export type SoundscapePresetName = "studio" | "glass" | "muted";

export const SOUND_CUES: readonly SoundCue[] = ["tap", "toggle", "switch", "pulse", "success", "warning", "open", "close"];

interface Voice {
  /** 起始频率（Hz） */
  freq: number;
  /** 结束频率（Hz），不填则保持不变；用于上滑 / 下滑的柔和脉冲 */
  to?: number;
  type: OscillatorType;
  /** 相对起音时刻（秒） */
  at: number;
  /** 时长（秒） */
  dur: number;
  /** 相对峰值 0–1 */
  gain: number;
}

/** studio 默认音色：每个提示音由 1–2 个极短声部叠加 */
const STUDIO_SCORE: Record<SoundCue, readonly Voice[]> = {
  tap: [{ freq: 1850, type: "sine", at: 0, dur: 0.035, gain: 0.55 }],
  toggle: [
    { freq: 1240, type: "triangle", at: 0, dur: 0.03, gain: 0.5 },
    { freq: 1660, type: "sine", at: 0.045, dur: 0.04, gain: 0.45 },
  ],
  switch: [{ freq: 980, to: 1320, type: "sine", at: 0, dur: 0.06, gain: 0.5 }],
  pulse: [
    { freq: 1174.7, type: "sine", at: 0, dur: 0.055, gain: 0.42 },
    { freq: 1760, type: "sine", at: 0.032, dur: 0.065, gain: 0.26 },
  ],
  success: [
    { freq: 880, type: "sine", at: 0, dur: 0.07, gain: 0.5 },
    { freq: 1318.5, type: "sine", at: 0.07, dur: 0.11, gain: 0.5 },
  ],
  warning: [
    { freq: 392, type: "triangle", at: 0, dur: 0.08, gain: 0.55 },
    { freq: 330, type: "triangle", at: 0.09, dur: 0.11, gain: 0.5 },
  ],
  open: [{ freq: 620, to: 940, type: "sine", at: 0, dur: 0.08, gain: 0.45 }],
  close: [{ freq: 900, to: 560, type: "sine", at: 0, dur: 0.08, gain: 0.42 }],
};

/** glass 旗舰玻璃音色：清脆高频晶体基音 + 极轻柔二次/三次泛音，短促通透不刺耳 */
const GLASS_SCORE: Record<SoundCue, readonly Voice[]> = {
  tap: [
    { freq: 2349, type: "sine", at: 0, dur: 0.042, gain: 0.46 },
    { freq: 3520, type: "sine", at: 0.004, dur: 0.032, gain: 0.20 },
  ],
  toggle: [
    { freq: 1760, type: "sine", at: 0, dur: 0.036, gain: 0.44 },
    { freq: 2637, type: "sine", at: 0.038, dur: 0.048, gain: 0.36 },
  ],
  switch: [
    { freq: 1480, to: 1975, type: "sine", at: 0, dur: 0.058, gain: 0.42 },
    { freq: 2960, type: "sine", at: 0.008, dur: 0.04, gain: 0.18 },
  ],
  pulse: [
    { freq: 1568, type: "sine", at: 0, dur: 0.05, gain: 0.38 },
    { freq: 2349, type: "sine", at: 0.025, dur: 0.06, gain: 0.24 },
  ],
  success: [
    { freq: 1318.5, type: "sine", at: 0, dur: 0.065, gain: 0.42 },
    { freq: 1975.5, type: "sine", at: 0.058, dur: 0.095, gain: 0.40 },
    { freq: 2637, type: "sine", at: 0.072, dur: 0.08, gain: 0.20 },
  ],
  warning: [
    { freq: 587.3, type: "triangle", at: 0, dur: 0.075, gain: 0.46 },
    { freq: 493.9, type: "sine", at: 0.082, dur: 0.095, gain: 0.42 },
  ],
  open: [
    { freq: 1046.5, to: 1568, type: "sine", at: 0, dur: 0.078, gain: 0.40 },
    { freq: 2093, type: "sine", at: 0.014, dur: 0.055, gain: 0.18 },
  ],
  close: [
    { freq: 1568, to: 1046.5, type: "sine", at: 0, dur: 0.072, gain: 0.38 },
  ],
};

const SCORES: Readonly<Record<Exclude<SoundscapePresetName, "muted">, Record<SoundCue, readonly Voice[]>>> = {
  studio: STUDIO_SCORE,
  glass: GLASS_SCORE,
};

/** 从根元素 data-soundscape-preset 读取当前生效的声景音色包（零反向依赖 theme 模块）。 */
export function readSoundscapePreset(
  root: HTMLElement | null = typeof document !== "undefined" ? document.documentElement : null,
): SoundscapePresetName {
  const raw = root?.dataset.soundscapePreset;
  if (raw === "glass" || raw === "muted" || raw === "studio") return raw;
  return "studio";
}

/** 主音量：刻意压低，接近“听得见但不打扰” */
const MASTER_GAIN = 0.06;
/** 全局最小间隔（毫秒）：连点、批量操作不会叠成刺耳的连串 */
const GLOBAL_GAP_MS = 45;
/** 同一提示音的最小间隔（毫秒） */
const SAME_CUE_GAP_MS = 90;

let context: AudioContext | null = null;
let master: GainNode | null = null;
let unavailable = false;
let lastAny = Number.NEGATIVE_INFINITY;
const lastCue = new Map<SoundCue, number>();

type AudioContextCtor = new () => AudioContext;

type GlobalAudioScope = typeof globalThis & {
  readonly webkitAudioContext?: AudioContextCtor;
};

function resolveCtor(): AudioContextCtor | null {
  const g: GlobalAudioScope = globalThis;
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

function ensureContext(): AudioContext | null {
  if (context) return context;
  if (unavailable) return null;
  const Ctor = resolveCtor();
  if (!Ctor) {
    unavailable = true;
    return null;
  }
  try {
    context = new Ctor();
    master = context.createGain();
    master.gain.value = MASTER_GAIN;
    master.connect(context.destination);
    return context;
  } catch {
    unavailable = true;
    context = null;
    master = null;
    return null;
  }
}

function schedule(
  ctx: AudioContext,
  out: GainNode,
  cue: SoundCue,
  preset: Exclude<SoundscapePresetName, "muted">,
): void {
  const base = ctx.currentTime;
  for (const v of SCORES[preset][cue]) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const start = base + v.at;
    const end = start + v.dur;
    osc.type = v.type;
    osc.frequency.setValueAtTime(v.freq, start);
    if (v.to !== undefined) osc.frequency.exponentialRampToValueAtTime(v.to, end);
    // 2ms 起音避免爆音，随后指数衰减到近乎静音
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, v.gain), start + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(env);
    env.connect(out);
    osc.onended = () => {
      try {
        osc.disconnect();
        env.disconnect();
      } catch {
        /* 已断开 */
      }
    };
    osc.start(start);
    osc.stop(end + 0.01);
  }
}

function throttled(cue: SoundCue, now: number): boolean {
  if (now - lastAny < GLOBAL_GAP_MS) return true;
  const prev = lastCue.get(cue);
  if (prev !== undefined && now - prev < SAME_CUE_GAP_MS) return true;
  lastAny = now;
  lastCue.set(cue, now);
  return false;
}

/**
 * 播放一个提示音。返回是否真的安排了发声（被节流、静默预设、环境不支持时为 false）。
 * 任何异常都被吞掉：声音只是锦上添花，绝不能影响交互本身。
 */
export function playCue(
  cue: SoundCue,
  now: number = typeof performance !== "undefined" ? performance.now() : Date.now(),
  preset: SoundscapePresetName = readSoundscapePreset(),
): boolean {
  try {
    if (preset === "muted") return false;
    if (throttled(cue, now)) return false;
    const ctx = ensureContext();
    if (!ctx || !master) return false;
    const out = master;
    if (ctx.state === "suspended") {
      // 自动播放策略：只能在用户手势后恢复；恢复失败就静默
      const resumed = ctx.resume?.();
      if (resumed && typeof resumed.then === "function") {
        resumed.then(() => {
          try {
            if (ctx.state === "running") schedule(ctx, out, cue, preset);
          } catch {
            /* 静默 */
          }
        }).catch(() => undefined);
        return true;
      }
    }
    schedule(ctx, out, cue, preset);
    return true;
  } catch {
    return false;
  }
}

/** 仅供测试：重置引擎内部状态与节流计时 */
export function resetSoundscapeEngine(): void {
  context = null;
  master = null;
  unavailable = false;
  lastAny = Number.NEGATIVE_INFINITY;
  lastCue.clear();
}
