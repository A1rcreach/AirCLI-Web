import { useSyncExternalStore } from "react";
import type { StorageKey } from "./keys";

/**
 * 强类型外部存储原语（Typed External Storage）。
 *
 * - 唯一允许直接触碰 `localStorage` 的位置；存储不可用（隐私模式、被禁用、SSR/jsdom 缺失）时退化为内存态，读写绝不抛错。
 * - 编解码器负责序列化格式；JSON 解析失败、版本不符或校验器拒绝时一律回退默认值。
 * - 同页写入经内存通知订阅者；其它标签页的修改经 `storage` 事件同步。
 * - 写入失败（配额满等）时保留内存态，本次会话内仍然生效。
 */

export interface StorageCodec<T> {
  decode(raw: string): T | undefined;
  encode(value: T): string;
}

/** 原始字符串编解码（值本身就是存储文本） */
export const rawStringCodec: StorageCodec<string> = {
  decode: (raw) => raw,
  encode: (value) => value,
};

/** 布尔开关，存储为 "1" / "0" */
export const flagCodec: StorageCodec<boolean> = {
  decode: (raw) => (raw === "1" ? true : raw === "0" ? false : undefined),
  encode: (value) => (value ? "1" : "0"),
};

/** 有限数字 */
export const numberCodec: StorageCodec<number> = {
  decode: (raw) => {
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : undefined;
  },
  encode: (value) => String(value),
};

/** 枚举字符串 */
export function enumCodec<T extends string>(values: readonly T[]): StorageCodec<T> {
  return {
    decode: (raw) => (values.includes(raw as T) ? (raw as T) : undefined),
    encode: (value) => value,
  };
}

export interface JsonCodecOptions<T> {
  /** 当前结构版本；声明后存储格式为 { v, data }，版本不符即回退默认值 */
  version?: number;
  /** 校验并规范化解析结果；返回 undefined 表示拒绝（回退默认值），可在此做逐字段容错 */
  validate?: (value: unknown) => T | undefined;
}

/** JSON 编解码：解析异常一律视为无效 */
export function jsonCodec<T>(options: JsonCodecOptions<T> = {}): StorageCodec<T> {
  const { version, validate } = options;
  return {
    decode(raw) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        return undefined;
      }
      if (version !== undefined) {
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return undefined;
        const envelope = parsed as { v?: unknown; data?: unknown };
        if (envelope.v !== version) return undefined;
        parsed = envelope.data;
      }
      if (validate) return validate(parsed);
      return parsed as T;
    },
    encode(value) {
      return JSON.stringify(version !== undefined ? { v: version, data: value } : value);
    },
  };
}

export type StorageBackend = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserBackend(): StorageBackend | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export interface StorageStoreOptions<T> {
  key: StorageKey;
  /** 缺失或无效时的默认值（须为稳定引用，供 useSyncExternalStore 比较） */
  fallback: T;
  codec: StorageCodec<T>;
  /** 指定后端（如设置缓存注入的内存存储）；缺省为浏览器 localStorage */
  backend?: StorageBackend | null;
  /** 值相等判定，默认 Object.is */
  equals?: (a: T, b: T) => boolean;
}

export interface StorageStore<T> {
  readonly key: StorageKey;
  get(): T;
  getFallback(): T;
  set(next: T | ((prev: T) => T)): void;
  remove(): void;
  subscribe(listener: () => void): () => void;
  /** 丢弃内存缓存，下次读取重新访问后端 */
  reload(): void;
}

const registry = new Set<StorageStore<unknown>>();
let listening = false;

function onStorageEvent(event: StorageEvent): void {
  for (const store of registry) {
    if (event.key === null || event.key === store.key) store.reload();
  }
}

function ensureCrossTabListener(): void {
  if (listening) return;
  try {
    if (typeof globalThis.addEventListener !== "function") return;
    globalThis.addEventListener("storage", onStorageEvent as EventListener);
    listening = true;
  } catch {
    /* 无 window */
  }
}

export function createStorageStore<T>(options: StorageStoreOptions<T>): StorageStore<T> {
  const { key, fallback, codec } = options;
  if (!key.startsWith("aircli.")) throw new Error(`存储键必须使用 aircli. 前缀: ${key}`);
  const equals = options.equals ?? Object.is;
  const listeners = new Set<() => void>();
  let cached: { value: T } | null = null;
  /** 后端写入失败或后端不可用时的内存态 */
  let memory: { value: T } | null = null;

  const backend = (): StorageBackend | null => (options.backend !== undefined ? options.backend : browserBackend());

  /** 上次解码所依据的原始文本；原始文本未变时复用已解码值，保证快照引用稳定 */
  let lastRaw: { raw: string | null; value: T } | null = null;

  const decodeRaw = (raw: string | null): T => {
    if (raw === null) return fallback;
    const decoded = codec.decode(raw);
    return decoded === undefined ? fallback : decoded;
  };

  const read = (): T => {
    if (memory) return memory.value;
    const b = backend();
    if (!b) return fallback;
    let raw: string | null;
    try {
      raw = b.getItem(key);
    } catch {
      return fallback;
    }
    if (lastRaw && lastRaw.raw === raw) return lastRaw.value;
    const value = decodeRaw(raw);
    lastRaw = { raw, value };
    return value;
  };

  const notify = () => {
    for (const l of listeners) l();
  };

  const store: StorageStore<T> = {
    key,
    get() {
      // 每次读取都核对后端原始文本：测试或非本原语写入也能被立即观察到
      const value = read();
      if (!cached || !equals(cached.value, value)) cached = { value };
      return cached.value;
    },
    getFallback: () => fallback,
    set(next) {
      const prev = store.get();
      const value = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
      let persisted = false;
      const b = backend();
      if (b) {
        try {
          b.setItem(key, codec.encode(value));
          persisted = true;
        } catch {
          persisted = false;
        }
      }
      memory = persisted ? null : { value };
      lastRaw = null;
      cached = { value };
      if (!equals(prev, value)) notify();
    },
    remove() {
      const prev = store.get();
      const b = backend();
      if (b) {
        try {
          b.removeItem(key);
        } catch {
          /* 忽略 */
        }
      }
      memory = null;
      lastRaw = null;
      cached = { value: fallback };
      if (!equals(prev, fallback)) notify();
    },
    subscribe(listener) {
      listeners.add(listener);
      ensureCrossTabListener();
      return () => {
        listeners.delete(listener);
      };
    },
    reload() {
      const prev = cached?.value;
      memory = null;
      lastRaw = null;
      cached = null;
      const next = store.get();
      if (prev === undefined || !equals(prev, next)) notify();
    },
  };
  registry.add(store as StorageStore<unknown>);
  return store;
}

/** 订阅存储并返回当前值；服务端/首帧快照为默认值 */
export function useStorageValue<T>(store: StorageStore<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, store.getFallback);
}

/** 动态键存储族（如按分栏 id 区分的宽度），按键惰性创建并复用 */
export function createStorageFamily<T>(options: Omit<StorageStoreOptions<T>, "key"> & { keyOf: (id: string) => StorageKey }) {
  const stores = new Map<string, StorageStore<T>>();
  return (id: string): StorageStore<T> => {
    let s = stores.get(id);
    if (!s) {
      s = createStorageStore<T>({ ...options, key: options.keyOf(id) });
      stores.set(id, s);
    }
    return s;
  };
}
