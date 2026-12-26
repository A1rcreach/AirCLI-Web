import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import {
  RenderCapabilityProbe,
  RenderRegistry,
  deriveRenderCapability,
  resolveAuroraStageOwner,
  type AuroraRenderMountOptions,
  type AuroraRenderStrategy,
  type AuroraRendererSession,
  type RenderRuntimeState,
  type RenderStrategyId,
} from "./index";
import { AuroraShaderStage } from "../../components/visual/AuroraShaderStage";

const materials = readFileSync(join(import.meta.dirname, "../../styles/materials.css"), "utf8");

function session(id: RenderStrategyId): AuroraRendererSession {
  return {
    strategyId: id,
    resize: vi.fn(),
    setTheme: vi.fn(),
    setVisibility: vi.fn(),
    setReducedMotion: vi.fn(),
    setQuality: vi.fn(),
    dispose: vi.fn(),
  };
}

/** 可控策略替身：挂载时按需上报状态，并暴露回调供测试推进状态。 */
function controllable(id: RenderStrategyId, initial: RenderRuntimeState | null) {
  let opts: AuroraRenderMountOptions | null = null;
  const strategy: AuroraRenderStrategy = {
    id,
    label: id,
    mount(o) {
      opts = o;
      if (initial) o.onStateChange(initial);
      return session(id);
    },
  };
  return {
    strategy,
    emit(state: RenderRuntimeState) {
      act(() => opts?.onStateChange(state));
    },
    fail() {
      act(() => opts?.onFatalFallback?.());
    },
  };
}

function registryWith(bound: RenderStrategyId, strategies: AuroraRenderStrategy[]) {
  const probe = new RenderCapabilityProbe();
  probe.reset(
    deriveRenderCapability({
      mainThreadWebGL: true,
      offscreenTransfer: bound === "worker-webgl",
      cspAllowsWorker: bound === "worker-webgl",
      workerWebGL: bound === "worker-webgl",
      supportsBackdropBlur: true,
    }),
  );
  return new RenderRegistry({ probe, strategies });
}

function mountStage(registry: RenderRegistry) {
  const style = document.createElement("style");
  style.textContent = materials;
  document.head.appendChild(style);
  const utils = render(
    <main data-stage="aurora">
      <AuroraShaderStage registry={registry} />
      <div className="ac-stage-aurora" data-part="stage-aurora" />
    </main>,
  );
  const stage = utils.container.querySelector<HTMLElement>(".ac-shader-stage");
  const aurora = utils.container.querySelector<HTMLElement>(".ac-stage-aurora");
  if (!stage || !aurora) throw new Error("stage or aurora layer missing");
  return { stage, aurora };
}

afterEach(() => {
  cleanup();
  document.head.querySelectorAll("style").forEach((s) => s.remove());
  delete document.documentElement.dataset.materialTier;
});

describe("舞台背景归属契约（WebGL 舞台 × CSS 丝绸兜底层）", () => {
  it("resolveAuroraStageOwner：WebGL 已绘帧归 webgl，pending / fallback / css-silk 归 css", () => {
    for (const strategy of ["worker-webgl", "main-webgl"] as const) {
      expect(resolveAuroraStageOwner(strategy, "running")).toBe("webgl");
      expect(resolveAuroraStageOwner(strategy, "static")).toBe("webgl");
      expect(resolveAuroraStageOwner(strategy, "paused")).toBe("webgl");
      expect(resolveAuroraStageOwner(strategy, "pending")).toBe("css");
      expect(resolveAuroraStageOwner(strategy, "fallback")).toBe("css");
    }
    for (const state of ["pending", "running", "static", "paused", "fallback"] as const) {
      expect(resolveAuroraStageOwner("css-silk", state)).toBe("css");
    }
  });

  it("CSS 契约不再依赖相邻兄弟选择器或 running 单一状态", () => {
    expect(materials).toContain(':has(> .ac-shader-stage[data-aurora-owner="webgl"]) > .ac-stage-aurora');
    expect(materials).not.toMatch(/\.ac-shader-stage\[data-render-state="running"\]\s*\+/);
  });

  for (const id of ["worker-webgl", "main-webgl"] as const) {
    it(`${id}：pending 时兜底层可见，running 与 static 英雄帧时兜底层确定性退场`, () => {
      const ctl = controllable(id, null);
      const silk = controllable("css-silk", "running");
      const others = (["worker-webgl", "main-webgl"] as const)
        .filter((other) => other !== id)
        .map((other) => controllable(other, "running").strategy);
      const registry = registryWith(id, [ctl.strategy, ...others, silk.strategy]);
      const { stage, aurora } = mountStage(registry);

      expect(stage.dataset.renderStrategy).toBe(id);
      expect(stage.dataset.renderState).toBe("pending");
      expect(stage.dataset.auroraOwner).toBe("css");
      expect(getComputedStyle(aurora).visibility).not.toBe("hidden");

      ctl.emit("running");
      expect(stage.dataset.auroraOwner).toBe("webgl");
      expect(getComputedStyle(aurora).opacity).toBe("0");
      expect(getComputedStyle(aurora).visibility).toBe("hidden");

      ctl.emit("static");
      expect(stage.dataset.auroraOwner).toBe("webgl");
      expect(getComputedStyle(aurora).opacity).toBe("0");
      expect(getComputedStyle(aurora).visibility).toBe("hidden");

      ctl.emit("fallback");
      expect(stage.dataset.auroraOwner).toBe("css");
      expect(getComputedStyle(aurora).visibility).not.toBe("hidden");
    });
  }

  it("css-silk 策略下兜底层保持可见", () => {
    document.documentElement.dataset.materialTier = "0";
    const worker = controllable("worker-webgl", "running");
    const main = controllable("main-webgl", "running");
    const silk = controllable("css-silk", "running");
    const registry = registryWith("worker-webgl", [worker.strategy, main.strategy, silk.strategy]);
    const { stage, aurora } = mountStage(registry);
    expect(stage.dataset.renderStrategy).toBe("css-silk");
    expect(stage.dataset.auroraOwner).toBe("css");
    expect(getComputedStyle(aurora).visibility).not.toBe("hidden");
    expect(getComputedStyle(aurora).opacity).not.toBe("0");
  });

  it("worker-webgl 致命回落到 css-silk 后兜底层重新接管，且切换瞬间不沿用上一会话状态", () => {
    const worker = controllable("worker-webgl", "running");
    const silk = controllable("css-silk", "static");
    const registry = registryWith("worker-webgl", [worker.strategy, silk.strategy]);
    const { stage, aurora } = mountStage(registry);
    expect(stage.dataset.auroraOwner).toBe("webgl");
    worker.fail();
    expect(stage.dataset.renderStrategy).toBe("css-silk");
    expect(stage.dataset.auroraOwner).toBe("css");
    expect(getComputedStyle(aurora).visibility).not.toBe("hidden");
  });
});
