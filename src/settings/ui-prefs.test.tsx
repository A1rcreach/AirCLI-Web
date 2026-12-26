import { afterEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute, renderWithProviders } from "../testing/render-with-providers";
import { createTestSettingSource } from "./testing";
import { Time } from "../components/composite/Time";
import { useToast } from "../components/base/toast-context";
import { unixSeconds } from "../primitive/time";
import { findToast, queryToast } from "../testing/toast";

// 2026-12-15 13:20:05 UTC
const TS = Date.UTC(2026, 11, 15, 13, 20, 5) / 1000;

afterEach(() => {
  document.documentElement.style.removeProperty("--font-scale");
  delete document.documentElement.dataset.density;
});

describe("界面偏好落到页面上", () => {
  it("ui.font_scale 与 ui.density 设到 <html>", async () => {
    await renderWithProviders(<p>x</p>, { settingSource: createTestSettingSource({ values: { "ui.font_scale": 115, "ui.density": "compact" } }) });
    await waitFor(() => expect(document.documentElement.style.getPropertyValue("--font-scale")).toBe("1.15"));
    expect(document.documentElement.dataset.density).toBe("compact");
  });

  it("ui.time_relative 开：列表时间是相对的，悬停是精确时间；关：直接显示精确时间", async () => {
    const { unmount } = await renderWithProviders(<Time ts={unixSeconds(TS)} now={unixSeconds(TS + 300)} />, { settingSource: createTestSettingSource({ values: { "ui.time_relative": true, "ui.time_zone": "UTC" } }) });
    const rel = await screen.findByText("5分钟前");
    expect(rel.getAttribute("title")).toBe("2026/12/15 13:20 UTC");
    unmount();
    await renderWithProviders(<Time ts={unixSeconds(TS)} now={unixSeconds(TS + 300)} />, { settingSource: createTestSettingSource({ values: { "ui.time_relative": false, "ui.time_zone": "UTC" } }) });
    expect(await screen.findByText("2026/12/15 13:20 UTC")).toBeTruthy();
  });

  it("ui.time_format = iso", async () => {
    await renderWithProviders(<Time ts={unixSeconds(TS)} now={unixSeconds(TS + 300)} seconds />, { settingSource: createTestSettingSource({ values: { "ui.time_relative": false, "ui.time_zone": "UTC", "ui.time_format": "iso" } }) });
    expect(await screen.findByText("2026-12-15T13:20:05Z")).toBeTruthy();
  });

  it("ui.sidebar_collapsed 与 ui.inspector_open 是外框的初始状态，只应用一次", async () => {
    const prevWidth = window.innerWidth;
    Object.defineProperty(window, "innerWidth", { value: 1440, configurable: true });
    try {
      await renderRoute("/governance/settings", { settingSource: createTestSettingSource({ values: { "ui.sidebar_collapsed": true, "ui.inspector_open": true } }) });
      const shell = () => document.querySelector("[data-app-shell]");
      await waitFor(() => expect(shell()?.getAttribute("data-sidebar")).toBe("collapsed"));
      expect(shell()?.getAttribute("data-inspector")).toBe("docked");
      await userEvent.click(screen.getByRole("button", { name: "展开或收起侧栏" }));
      await waitFor(() => expect(shell()?.getAttribute("data-sidebar")).toBe("expanded"));
    } finally {
      Object.defineProperty(window, "innerWidth", { value: prevWidth, configurable: true });
    }
  });
});

function Notify() {
  const notify = useToast();
  return <button onClick={() => notify({ title: "已保存" })}>弹</button>;
}

describe("ui.toast_duration_ms", () => {
  it("提示条按配置的时长自动消失", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      await renderWithProviders(<Notify />, { settingSource: createTestSettingSource({ values: { "ui.toast_duration_ms": 3000 } }) });
      await userEvent.click(await screen.findByRole("button", { name: "弹" }));
      expect(await findToast("已保存")).toBeTruthy();
      await act(async () => { await vi.advanceTimersByTimeAsync(2500); });
      expect(queryToast("已保存")).toBeTruthy();
      await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
      await waitFor(() => expect(queryToast("已保存")).toBeNull());
    } finally {
      vi.useRealTimers();
    }
  });
});
