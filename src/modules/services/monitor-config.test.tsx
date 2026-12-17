import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { createTestSettingSource } from "../../settings/testing";
import { createTestServicesSource, service } from "./testing";
import { toWireMonitor } from "./source";

const READS = { "service.list": verdict(true), "service.show": verdict(true), "service.logs": verdict(true), "service.stats": verdict(true) };
const OPS = { ...READS, "service.update": verdict(true, "write", "standard") };

describe("toWireMonitor", () => {
  it("把概况草稿收成契约线格式，空串字段省略", () => {
    expect(
      toWireMonitor({
        enabled: true,
        paths: ["html"],
        externalDeps: ["/opt/lib"],
        history: { enabled: true, interval: "30s", rawRetention: "7d", aggregate: "", aggRetention: "" },
      }),
    ).toEqual({
      enabled: true,
      paths: ["html"],
      external_deps: ["/opt/lib"],
      history: { enabled: true, interval: "30s", raw_retention: "7d" },
    });
    expect(toWireMonitor({ enabled: null, paths: [], externalDeps: [], history: { enabled: false, interval: "", rawRetention: "", aggregate: "", aggRetention: "" } })).toEqual({
      paths: [],
      external_deps: [],
      history: { enabled: false },
    });
  });
});

describe("服务概况：监视配置编辑", () => {
  it("保存时带回完整 spec 与 revision，只改 monitor", async () => {
    const svc = service({ name: "web", revision: 4 });
    const servicesSource = createTestServicesSource({
      services: [svc],
      details: {
        web: {
          monitor: { enabled: false, paths: [], externalDeps: [], history: { enabled: false, interval: "", rawRetention: "", aggregate: "", aggRetention: "" } },
        },
      },
    });
    await renderRoute("/services/web", {
      servicesSource,
      accessSource: createTestFactSource({ ops: OPS }),
      settingSource: createTestSettingSource(),
    });
    const panel = await screen.findByRole("region", { name: "行为监视" });
    await userEvent.click(within(panel).getByRole("button", { name: "编辑监视配置" }));
    const switches = within(panel).getAllByRole("switch");
    const enabledSwitch = switches[0];
    const historySwitch = switches[1];
    if (!enabledSwitch || !historySwitch) throw new Error("expected monitor and history switches");
    await userEvent.click(enabledSwitch);
    await userEvent.click(historySwitch);
    await userEvent.type(within(panel).getByLabelText("采样间隔"), "30s");
    await userEvent.type(within(panel).getByLabelText("原始数据保留"), "7d");
    const paths = within(panel).getByPlaceholderText(/一行一个路径/);
    await userEvent.clear(paths);
    await userEvent.type(paths, "html");
    await userEvent.click(within(panel).getByRole("button", { name: /保存监视配置/ }));
    await userEvent.click(await screen.findByRole("button", { name: /^确认$/ }));
    await waitFor(() => expect(servicesSource.calls.some((c) => c.startsWith("update web rev 4"))).toBe(true));
    expect(servicesSource.lastUpdate).toMatchObject({
      revision: 4,
      spec: { name: "web" },
      monitor: {
        enabled: true,
        paths: ["html"],
        history: { enabled: true, interval: "30s", raw_retention: "7d" },
      },
    });
    expect(servicesSource.lastUpdate?.spec.listen_ports).toEqual(svc.ports);
    expect(servicesSource.lastUpdate?.spec.runtime.kind).toBe(svc.runtime);
  });

  it("revision 冲突时明确提示，不静默覆盖", async () => {
    const svc = service({ name: "web", revision: 2 });
    const servicesSource = createTestServicesSource({
      services: [svc],
      details: {
        web: {
          monitor: { enabled: true, paths: ["a"], externalDeps: [], history: { enabled: false, interval: "", rawRetention: "", aggregate: "", aggRetention: "" } },
        },
      },
    });
    await renderRoute("/services/web", {
      servicesSource,
      accessSource: createTestFactSource({ ops: OPS }),
      settingSource: createTestSettingSource(),
    });
    const panel = await screen.findByRole("region", { name: "行为监视" });
    await userEvent.click(within(panel).getByRole("button", { name: "编辑监视配置" }));
    // 表单已按 revision 2 载入；此时模拟别人把服务推到 5
    servicesSource.data = servicesSource.data.map((s) => (s.name === "web" ? { ...s, revision: 5 } : s));
    await userEvent.type(within(panel).getByPlaceholderText(/一行一个外部依赖/), "/opt/x");
    await userEvent.click(within(panel).getByRole("button", { name: /保存监视配置/ }));
    await userEvent.click(await screen.findByRole("button", { name: /^确认$/ }));
    expect(await screen.findByText(/契约已被别人改过/)).toBeTruthy();
    expect(servicesSource.calls.filter((c) => c.startsWith("update web")).length).toBe(1);
  });

  it("没有 service.update 权限时不可保存并写明原因", async () => {
    const servicesSource = createTestServicesSource({ services: [service({ name: "web" })] });
    await renderRoute("/services/web", {
      servicesSource,
      accessSource: createTestFactSource({
        ops: { ...READS, "service.update": verdict(false, "write", "none", "admin-required") },
      }),
    });
    const panel = await screen.findByRole("region", { name: "行为监视" });
    await userEvent.click(within(panel).getByRole("button", { name: "编辑监视配置" }));
    expect(within(panel).getByRole("note").textContent).toMatch(/管理员/);
    expect(within(panel).getByRole("button", { name: /保存监视配置/ })).toHaveAttribute("aria-disabled", "true");
  });
});
