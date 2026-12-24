import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestSystemSource, SAMPLE_SYSTEM } from "./testing";

describe("系统信息页", () => {
  it("展示主机代理、控制服务与内部通道证书代次，并提供设置面板跳转入口而非可写表格", async () => {
    await renderRoute("/hosts/local/system", { systemSource: createTestSystemSource() });
    expect(await screen.findByText("/run/airctl/api.sock")).toBeTruthy();
    expect(screen.getByText("12 小时")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByRole("link", { name: "平台治理 › 系统设置" }).getAttribute("href")).toBe("/governance/settings");
  });

  it("控制服务未配置 web 段时显示未启用提示而非控制字段", async () => {
    await renderRoute("/hosts/local/system", { systemSource: createTestSystemSource({ ...SAMPLE_SYSTEM, control: { ...SAMPLE_SYSTEM.control, configured: false } }) });
    expect(await screen.findByText("配置文件里没有 web 段：控制服务没有启用。")).toBeTruthy();
  });
});
