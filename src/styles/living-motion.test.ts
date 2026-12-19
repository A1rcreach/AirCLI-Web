import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const css = readFileSync(join(import.meta.dirname, "motion.css"), "utf8");

function keyframes(name: string): string {
  const start = css.lastIndexOf(`@keyframes ${name} {`);
  expect(start, `缺少 @keyframes ${name}`).toBeGreaterThan(-1);
  return css.slice(start, css.indexOf("\n}", start));
}

describe("呼吸感与生命力界面", () => {
  it("背景光场漂移与状态呼吸只动 transform / opacity", () => {
    for (const name of ["ambient-drift", "aurora-ribbon-a", "aurora-ribbon-b", "meter-shimmer", "meter-tip-pulse", "telemetry-pulse", "node-pulse", "breathe"]) {
      const body = keyframes(name);
      const props = [...body.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
      expect(props.length).toBeGreaterThan(0);
      expect(props.filter((p) => p !== "transform" && p !== "opacity")).toEqual([]);
    }
  });

  it("背景漂移周期在 18–26 秒之间", () => {
    const m = css.match(/animation: ambient-drift (\d+)s/);
    expect(m).not.toBeNull();
    const seconds = Number(m?.[1]);
    expect(seconds).toBeGreaterThanOrEqual(18);
    expect(seconds).toBeLessThanOrEqual(26);
  });

  it("减弱动态效果时彻底停止微动", () => {
    const blocks = css.split("@media (prefers-reduced-motion: reduce)").slice(1).join("\n");
    expect(blocks).toContain("[data-app-shell]::before");
    expect(blocks).toContain("animation: none !important");
    expect(css).toContain(':root[data-motion="reduce"] [data-app-shell]::before');
  });
});
