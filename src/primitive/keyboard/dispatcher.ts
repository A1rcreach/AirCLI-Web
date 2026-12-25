import { keysOverlap } from "./sequence";

export interface Shortcut {
  id: string;
  /** "mod+k" 这类组合，或 "g s" 这类无修饰序列 */
  keys: string;
  run: () => void;
}

export type NavKeyHandler = (event: KeyboardEvent, ctx: { inEditable: boolean }) => boolean;

const SEQUENCE_TIMEOUT_MS = 1200;

/**
 * 应用里唯一的快捷键分发：一个 keydown 监听，所有快捷键都在这里登记。
 * 无修饰序列与 Alt 组合键在焦点位于输入控件时不触发；mod 组合键随时触发。
 */
export class ShortcutDispatcher {
  private bindings = new Map<string, Shortcut>();
  private navHandlers = new Set<NavKeyHandler>();
  private listeners = new Set<() => void>();
  private buffer: string[] = [];
  private last = 0;
  private snapshot: readonly Shortcut[] = [];

  register(shortcut: Shortcut): () => void {
    const clash = [...this.bindings.values()].find((b) => b.id !== shortcut.id && keysOverlap(b.keys, shortcut.keys));
    if (clash) console.warn("快捷键冲突：" + shortcut.keys + " 与 " + clash.id);
    this.bindings.set(shortcut.id, shortcut);
    this.changed();
    return () => {
      if (this.bindings.get(shortcut.id) === shortcut) {
        this.bindings.delete(shortcut.id);
        this.changed();
      }
    };
  }

  /** 登记非字符导航键处理器（ArrowDown / ArrowUp / Enter / Escape），后登记者优先 */
  registerNavHandler(handler: NavKeyHandler): () => void {
    this.navHandlers.add(handler);
    return () => {
      this.navHandlers.delete(handler);
    };
  }

  handleNav(event: KeyboardEvent, ctx: { inEditable: boolean }): boolean {
    const list = [...this.navHandlers].reverse();
    for (const handler of list) {
      if (handler(event, ctx)) return true;
    }
    return false;
  }

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  };

  /** 当前登记的全部绑定（冲突检查用） */
  list = (): readonly Shortcut[] => this.snapshot;

  private changed() {
    this.snapshot = [...this.bindings.values()];
    this.listeners.forEach((l) => l());
  }

  /** 返回是否已处理（调用方据此 preventDefault） */
  handle(key: string, { inEditable, now }: { inEditable: boolean; now: number }): boolean {
    // Alt 组合键视同单字符快捷键：焦点位于输入控件时不触发
    if (key.startsWith("alt+")) {
      this.buffer = [];
      if (inEditable) return false;
      const hit = this.snapshot.find((b) => b.keys === key);
      hit?.run();
      return Boolean(hit);
    }
    if (key.startsWith("mod+")) {
      this.buffer = [];
      const hit = this.snapshot.find((b) => b.keys === key);
      hit?.run();
      return Boolean(hit);
    }
    if (inEditable) return false;
    if (now - this.last > SEQUENCE_TIMEOUT_MS) this.buffer = [];
    this.last = now;
    for (const candidate of [[...this.buffer, key], [key]]) {
      const seq = candidate.join(" ");
      const hit = this.snapshot.find((b) => b.keys === seq);
      if (hit) {
        this.buffer = [];
        hit.run();
        return true;
      }
      if (this.snapshot.some((b) => b.keys.startsWith(seq + " "))) {
        this.buffer = candidate;
        return false;
      }
    }
    this.buffer = [];
    return false;
  }
}
