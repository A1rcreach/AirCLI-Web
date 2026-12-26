import { useCallback, useState } from "react";
import {
  clampSplitSize,
  clearSplitSize,
  readSplitSize,
  writeSplitSize,
} from "../primitive/split-size";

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
