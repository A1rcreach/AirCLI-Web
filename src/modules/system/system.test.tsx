import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestSystemSource, SAMPLE_SYSTEM } from "./testing";

describe("系统信息页", () => {
  it("守护进程、CTL 服务、链路代次与运行时设置（时长带单位，改过的标出）", async () => {
    await renderRoute("/system", { systemSource: createTestSystemSource() });
    expect(await screen.findByText("/run/airctl/daemon.sock")).toBeTruthy();
    expect(screen.getByText("12小时")).toBeTruthy();
    const table = screen.getByRole("table", { name: "运行时设置" });
    expect(within(table).getByText("30分钟")).toBeTruthy();
    expect(within(table).getAllByText("已改")).toHaveLength(1);
  });
  it("CTL 服务没配置时不列它的字段", async () => {
    await renderRoute("/system", { systemSource: createTestSystemSource({ ...SAMPLE_SYSTEM, ctl: { ...SAMPLE_SYSTEM.ctl, configured: false } }) });
    expect(await screen.findByText("配置文件里没有 web 段：CTL 服务没有启用。")).toBeTruthy();
  });
});
