import type { Command } from "./command";

interface Contribution {
  order: number;
  commands: readonly Command[];
}

/**
 * 命令总线仓库：各贡献者（全局壳、业务页面、后续单机/全局作用域）按唯一 id 登记自己的命令，
 * 按 order 升序（同 order 按登记先后）合并；同一命令 id 只保留排序靠前的那条。
 */
export class CommandBusStore {
  private readonly contributions = new Map<string, Contribution>();
  private readonly listeners = new Set<() => void>();
  private snapshot: readonly Command[] = [];

  register(id: string, commands: readonly Command[], order = 0): void {
    this.contributions.set(id, { order, commands });
    this.rebuild();
  }

  unregister(id: string): void {
    if (this.contributions.delete(id)) this.rebuild();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): readonly Command[] => this.snapshot;

  contributorIds(): readonly string[] {
    return [...this.contributions.keys()];
  }

  private rebuild(): void {
    const sorted = [...this.contributions.entries()].sort((a, b) => a[1].order - b[1].order);
    const seen = new Set<string>();
    const merged: Command[] = [];
    for (const [, c] of sorted) {
      for (const cmd of c.commands) {
        if (seen.has(cmd.id)) continue;
        seen.add(cmd.id);
        merged.push(cmd);
      }
    }
    this.snapshot = merged;
    for (const l of this.listeners) l();
  }
}
