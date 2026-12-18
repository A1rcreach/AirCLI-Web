import { useEffect, useRef, useState } from "react";

interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  format?: (n: number) => string;
  className?: string;
}

/**
 * 精密仪器数字插值显示：数值变化时平滑过渡（tabular-nums 零抖动）。
 */
export function AnimatedNumber({ value, decimals = 0, format, className }: AnimatedNumberProps) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);
  const reduced = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  useEffect(() => {
    const startVal = prevRef.current;
    prevRef.current = value;
    if (reduced || !Number.isFinite(value) || startVal === value || typeof requestAnimationFrame === "undefined") {
      return;
    }
    const duration = 320;
    const startTime = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(startVal + (value - startVal) * eased);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, reduced]);

  const shown = reduced || !Number.isFinite(value) ? value : display;
  const text = format ? format(shown) : shown.toFixed(decimals);
  return <span className={className ? `tabular-nums ${className}` : "tabular-nums"}>{text}</span>;
}
