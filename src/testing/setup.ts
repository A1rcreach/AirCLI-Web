import "@testing-library/jest-dom/vitest";
import { afterEach, beforeAll, vi } from "vitest";
import { cleanup, configure } from "@testing-library/react";
import { MotionGlobalConfig } from "motion/react";
import { resetNavMemory } from "../app/nav-memory";
import { installCatalogForTests } from "../i18n/catalog-registry";
import { zhCN } from "../i18n/messages/zh-CN";
import { en } from "../i18n/messages/en";
import type { Messages } from "../i18n/locale-types";
import { installContractMessagesForTests } from "../contract/catalog/messages-registry";
import { messages as contractMessages } from "../contract/catalog/messages";

// jsdom 下没有真实合成帧率，AnimatePresence 退场动画依赖 rAF 在高负载下易拖慢或超时；
// 跳过动画逐帧推进使 motion 立即收敛到目标态，消除时序脆弱性而不改生产运行时。
MotionGlobalConfig.skipAnimations = true;

configure({ asyncUtilTimeout: 3000 });

beforeAll(() => {
  installCatalogForTests("zh-CN", zhCN as Messages);
  installCatalogForTests("en", en as Messages);
  installContractMessagesForTests(contractMessages);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-color-scheme");
  document.documentElement.removeAttribute("data-surface-mode");
  document.documentElement.removeAttribute("data-stage");
  document.documentElement.removeAttribute("data-motion-preset");
  document.documentElement.removeAttribute("data-material-tier");
  document.documentElement.removeAttribute("data-density");
  document.documentElement.removeAttribute("lang");
  document.documentElement.style.removeProperty("--font-scale");
  try {
    globalThis.localStorage?.clear();
  } catch {
    /* 忽略 */
  }
  try {
    globalThis.sessionStorage?.clear();
  } catch {
    /* 忽略 */
  }
  resetNavMemory();
  // 词典注册表在 afterEach 中重新注入，避免个别用例 reset 后污染后续用例
  installCatalogForTests("zh-CN", zhCN as Messages);
  installCatalogForTests("en", en as Messages);
  installContractMessagesForTests(contractMessages);
});

// jsdom 缺少 Radix / ECharts / WebGL 探测依赖的部分浏览器 API
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= function scrollIntoView() {};
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.setPointerCapture ??= () => {};
Element.prototype.releasePointerCapture ??= () => {};
window.scrollTo = (() => {}) as typeof window.scrollTo;
window.matchMedia ??= ((query: string) => ({ matches: false, media: query, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia;
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext;
