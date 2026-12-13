/**
 * 无修饰键的按键序列（如 "g s"）：解析、冲突检查与逐键匹配。纯函数，不含任何业务表。
 * 设置值的条目形如 "g s=services"：左边是按键序列（空格分隔的单个字符，1–3 个），右边是目标 id。
 */
export interface SequenceBinding {
  keys: readonly string[];
  target: string;
}

export type SequenceProblem = "syntax" | "duplicate" | "prefix" | "reserved" | "unknown-target";

const KEY = /^[a-z0-9]$/;

export function parseBinding(entry: string): SequenceBinding | null {
  const eq = entry.indexOf("=");
  if (eq < 0) return null;
  const keys = entry.slice(0, eq).trim().toLowerCase().split(/\s+/).filter(Boolean);
  const target = entry.slice(eq + 1).trim();
  if (keys.length < 1 || keys.length > 3 || !keys.every((k) => KEY.test(k)) || !target) return null;
  return { keys, target };
}

export function formatBinding(b: SequenceBinding): string {
  return b.keys.join(" ") + "=" + b.target;
}

/**
 * 逐条给出问题：语法错误、与别条重复、互为前缀（较短的一条会抢先触发）、首键与已占用的单键快捷键冲突、目标不存在。
 * reserved 是应用里已占用的无修饰单键（由调用方传入）。
 */
export function findProblems(entries: readonly string[], { targets, reserved }: { targets: ReadonlySet<string>; reserved: ReadonlySet<string> }): (SequenceProblem | null)[] {
  const parsed = entries.map(parseBinding);
  return parsed.map((b, i) => {
    if (!b) return "syntax";
    if (b.keys.length === 1 && reserved.has(b.keys[0] ?? "")) return "reserved";
    if (!targets.has(b.target)) return "unknown-target";
    const seq = b.keys.join(" ");
    for (const [j, o] of parsed.entries()) {
      if (j === i || !o) continue;
      const other = o.keys.join(" ");
      if (other === seq) return "duplicate";
      if (seq.startsWith(other + " ") || other.startsWith(seq + " ")) return "prefix";
    }
    return null;
  });
}

/** 逐键匹配器：命中返回目标；无前缀可续或超时则清空缓冲。 */
export function createSequenceMatcher(bindings: readonly SequenceBinding[], timeoutMs = 1200) {
  let buffer: string[] = [];
  let last = 0;
  return {
    feed(key: string, now: number): string | null {
      if (now - last > timeoutMs) buffer = [];
      last = now;
      buffer = [...buffer, key.toLowerCase()];
      const seq = buffer.join(" ");
      const hit = bindings.find((b) => b.keys.join(" ") === seq);
      if (hit) {
        buffer = [];
        return hit.target;
      }
      if (!bindings.some((b) => b.keys.join(" ").startsWith(seq + " "))) buffer = [];
      return null;
    },
    get pending() {
      return buffer.length > 0;
    },
  };
}
