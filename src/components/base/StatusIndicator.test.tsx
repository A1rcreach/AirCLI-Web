import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { StatusIndicator, type StatusSize, type StatusState } from "./StatusIndicator";

const STATES: readonly StatusState[] = ["online", "offline", "warning", "critical", "joining", "maintenance"];
const SIZES: readonly StatusSize[] = ["card", "header", "kpi"];
const css = readFileSync(join(import.meta.dirname, "../../styles/motion.css"), "utf8");
const tokens = readFileSync(join(import.meta.dirname, "../../styles/tokens.css"), "utf8");

function indicator(container: HTMLElement): HTMLElement {
  const el = container.querySelector<HTMLElement>("[data-status-indicator]");
  if (!el) throw new Error("missing indicator");
  return el;
}

describe("StatusIndicator 一等状态指示原语", () => {
  it.each(STATES)("渲染 %s 态的分层结构（柔光晕 + 光晕环 + 核心点）", (state) => {
    const { container } = render(<StatusIndicator state={state} />);
    const el = indicator(container);
    expect(el.dataset.statusIndicator).toBe(state);
    expect(el.querySelector(".ac-status-halo")).not.toBeNull();
    expect(el.querySelector(".ac-status-ring")).not.toBeNull();
    expect(el.querySelector(".ac-status-core")).not.toBeNull();
  });

  it.each(SIZES)("支持 %s 尺寸变体，默认 card", (size) => {
    const { container } = render(<StatusIndicator state="online" size={size} />);
    expect(indicator(container).dataset.statusSize).toBe(size);
  });

  it("默认尺寸为 card", () => {
    const { container } = render(<StatusIndicator state="online" />);
    expect(indicator(container).dataset.statusSize).toBe("card");
  });

  it("无 label 时为装饰性 aria-hidden；有 label 时暴露 role=img", () => {
    const a = render(<StatusIndicator state="offline" />);
    expect(indicator(a.container).getAttribute("aria-hidden")).toBe("true");
    expect(indicator(a.container).getAttribute("role")).toBeNull();
    const b = render(<StatusIndicator state="online" label="在线" />);
    const el = indicator(b.container);
    expect(el.getAttribute("role")).toBe("img");
    expect(el.getAttribute("aria-label")).toBe("在线");
    expect(el.getAttribute("aria-hidden")).toBeNull();
  });

  it("六态各自绑定语义色令牌，且零硬编码色值", () => {
    for (const state of STATES) {
      expect(css).toContain(`.ac-status[data-status-indicator="${state}"] { --status-color: var(--status-${state}); }`);
    }
    const start = css.indexOf("一等状态指示原语");
    const block = css.slice(start);
    expect(block).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(\s*\d/);
    for (const theme of ["dark", "light", "glass", "violet", "slate", "lumen"]) {
      expect(tokens).toContain(`[data-theme="${theme}"]`);
    }
    expect(tokens.match(/--status-online:/g)?.length).toBe(6);
    expect(tokens.match(/--hub-crown-gold:/g)?.length).toBe(6);
  });

  it("六态动效节奏互不相同：心跳 / 静止 / 慢脉冲 / 锐脉冲 / 环绕扫动 / 虚线环", () => {
    expect(css).toContain("animation: status-heartbeat-ring 2.4s");
    expect(css).toContain("animation: status-warning-ring 3.2s");
    expect(css).toContain("animation: status-critical-ring 0.9s");
    expect(css).toContain("animation: status-joining-sweep 1.6s linear infinite");
    expect(css).toContain('.ac-status[data-status-indicator="maintenance"] .ac-status-ring');
    expect(css).toMatch(/maintenance"\] \.ac-status-ring \{[^}]*dashed/);
    expect(css).not.toMatch(/offline"\] \.ac-status-\w+ \{\s*animation/);
    // 心跳为双拍：关键帧含两次峰值
    const hb = css.slice(css.indexOf("@keyframes status-heartbeat-ring"));
    const body = hb.slice(0, hb.indexOf("\n  }"));
    expect(body).toContain("10%");
    expect(body).toContain("32%");
  });

  it("动效关键帧只动 transform / opacity", () => {
    for (const name of [
      "status-heartbeat-ring",
      "status-heartbeat-core",
      "status-heartbeat-halo",
      "status-warning-ring",
      "status-warning-halo",
      "status-critical-ring",
      "status-critical-core",
      "status-joining-sweep",
      "map-beacon-breathe",
    ]) {
      const start = css.indexOf(`@keyframes ${name} {`);
      expect(start, name).toBeGreaterThan(-1);
      const body = css.slice(start, css.indexOf("\n  }", start));
      const props = [...body.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
      expect(props.filter((p) => p !== "transform" && p !== "opacity"), name).toEqual([]);
    }
  });

  it("reduced-motion 与 data-motion=reduce 下冻结动画", () => {
    const media = css.split("@media (prefers-reduced-motion: reduce)").slice(1).join("\n");
    expect(media).toContain(".ac-status .ac-status-ring");
    expect(css).toContain(':root[data-motion="reduce"] .ac-status .ac-status-ring');
  });
});
