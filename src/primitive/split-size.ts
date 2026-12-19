import { useCallback, useState } from "react";
import { SPLIT_STORAGE_PREFIX, createStorageFamily, numberCodec, splitSizeKey } from "./storage";

/**
 * 可缩放分栏宽度本机持久化：经 src/primitive/storage（键前缀 aircli.split.），绝不写入后端设置。
 * 读取时按 [min, max] 钳制，存储不可用时退化为组件内状态，永不抛错。
 */

export { SPLIT_STORAGE_PREFIX };

const splitStores = createStorageFamily<number | null>({
  keyOf: splitSizeKey,
  fallback: null,
  codec: numberCodec,
});

export function clampSplitSize(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.round(Math.min(max, Math.max(min, value)));
}

export function readSplitSize(paneId: string, defaultPx: number, min: number, max: number): number {
  const stored = splitStores(paneId).get();
  if (stored !== null) return clampSplitSize(stored, min, max);
  return clampSplitSize(defaultPx, min, max);
}

export function writeSplitSize(paneId: string, px: number): void {
  splitStores(paneId).set(Math.round(px));
}

export function clearSplitSize(paneId: string): void {
  splitStores(paneId).remove();
}

export interface UseSplitSizeOptions {
  defaultPx: number;
  min: number;
  max: number;
}

export function useSplitSize(paneId: string, { defaultPx, min, max }: UseSplitSizeOptions) {
  const [size, setSizeState] = useState<number>(() => readSplitSize(paneId, defaultPx, min, max));
  const [isDragging, setIsDragging] = useState(false);

  const setSize = useCallback(
    (next: number) => {
      const clamped = clampSplitSize(next, min, max);
      setSizeState(clamped);
      writeSplitSize(paneId, clamped);
    },
    [paneId, min, max],
  );

  const reset = useCallback(() => {
    const fallback = clampSplitSize(defaultPx, min, max);
    setSizeState(fallback);
    clearSplitSize(paneId);
  }, [paneId, defaultPx, min, max]);

  return { size, setSize, reset, isDragging, setIsDragging };
}
