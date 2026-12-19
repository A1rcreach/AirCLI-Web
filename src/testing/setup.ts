import "@testing-library/jest-dom/vitest";
import { afterEach, vi } from "vitest";
import { cleanup, configure } from "@testing-library/react";
import { resetNavMemory } from "../primitive/nav-memory";

configure({ asyncUtilTimeout: 3000 });

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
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
  resetNavMemory();
});

// jsdom 缺少 Radix / ECharts 依赖的部分浏览器 API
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
