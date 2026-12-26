/**
 * 快捷键的按键表示与冲突检查（纯函数，不含业务表）。
 * 一个绑定的 keys 是空格分隔的若干“键”：带修饰键的组合只能单独成一键（如 "mod+k"，mod = Ctrl 或 ⌘）；
 * 无修饰键的单字符可以组成 1–3 键的序列（如 "g s"）。
 * 两键跳转的设置条目形如 "g s=services"：左边是序列，右边是目标 id。
 */
export interface SequenceBinding {
  keys: readonly string[];
  target: string;
}

export type SequenceProblem = "syntax" | "duplicate" | "prefix" | "taken" | "unknown-target";

const PLAIN = /^[a-z0-9]$/;

export function parseBinding(entry: string): SequenceBinding | null {
  const eq = entry.indexOf("=");
  if (eq < 0) return null;
  const keys = entry.slice(0, eq).trim().toLowerCase().split(/\s+/).filter(Boolean);
  const target = entry.slice(eq + 1).trim();
  if (keys.length < 1 || keys.length > 3 || !keys.every((k) => PLAIN.test(k)) || !target) return null;
  return { keys, target };
}

export function formatBinding(b: SequenceBinding): string {
  return b.keys.join(" ") + "=" + b.target;
}

/** 两个按键串是否冲突：相同，或一个是另一个的前缀（较短的会抢先触发）。 */
export function keysOverlap(a: string, b: string): "same" | "prefix" | null {
  if (a === b) return "same";
  return a.startsWith(b + " ") || b.startsWith(a + " ") ? "prefix" : null;
}

/**
 * 逐条给出问题：语法错误、与别条重复、互为前缀、与分发器里已登记的其他快捷键冲突、目标不存在。
 * taken 是分发器里除这些条目自身以外的全部绑定的按键串。
 */
export function findProblems(entries: readonly string[], { targets, taken }: { targets: ReadonlySet<string>; taken: readonly string[] }): (SequenceProblem | null)[] {
  const parsed = entries.map(parseBinding);
  return parsed.map((b, i) => {
    if (!b) return "syntax";
    if (!targets.has(b.target)) return "unknown-target";
    const seq = b.keys.join(" ");
    if (taken.some((t) => keysOverlap(seq, t))) return "taken";
    for (const [j, o] of parsed.entries()) {
      if (j === i || !o) continue;
      const hit = keysOverlap(seq, o.keys.join(" "));
      if (hit) return hit === "same" ? "duplicate" : "prefix";
    }
    return null;
  });
}

/**
 * 把 Alt 组合键按物理键码归一成 "alt+<字母>" 或 "alt+shift+<字母>"；
 * macOS 下 Option 会改写 e.key，故只看 e.code。带 Ctrl/Cmd 或非字母键返回 null。
 */
export function altChordOf(e: { code: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }): string | null {
  if (!e.altKey || e.ctrlKey || e.metaKey) return null;
  const m = /^Key([A-Z])$/.exec(e.code);
  if (!m) return null;
  const letter = m[1];
  if (!letter) return null;
  return (e.shiftKey ? "alt+shift+" : "alt+") + letter.toLowerCase();
}

/** 把键盘事件归一成一个“键”；不可作为快捷键的事件返回 null。 */
export function keyOf(e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }): string | null {
  if (e.altKey) return null;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (e.ctrlKey || e.metaKey) return "mod+" + key;
  return e.key.length === 1 && !e.shiftKey ? key : null;
}
