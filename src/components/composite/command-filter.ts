export interface Command {
  id: string;
  label: string;
  group: string;
  keywords?: readonly string[];
  run: () => void;
  /** 有值时条目仍列出但不可执行，选中（悬停或键盘移到）时显示原因 */
  disabledReason?: string;
}

/** 纯函数：按标签和关键字做不区分大小写的子序列匹配，前缀命中排在前面。 */
export function filterCommands(commands: readonly Command[], query: string): Command[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...commands];
  const score = (text: string): number => {
    const s = text.toLowerCase();
    if (s.startsWith(q)) return 3;
    if (s.includes(q)) return 2;
    let i = 0;
    for (const ch of s) if (ch === q[i]) i++;
    return i === q.length ? 1 : 0;
  };
  return commands
    .map((c) => ({ c, s: Math.max(score(c.label), ...(c.keywords ?? []).map(score)) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.c);
}
