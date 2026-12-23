import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { createTestSettingSource } from "../../settings/testing";
import { createTestServicesSource, service } from "./testing";
import { toWireMonitor } from "./source";
import { renderBackendText } from "../../i18n/backend-text";

const READS = { "service.list": verdict(true), "service.show": verdict(true), "service.logs": verdict(true), "service.stats": verdict(true) };
const OPS = { ...READS, "service.update": verdict(true, "write", "standard"), "service.monitor.catalog": verdict(true) };

describe("toWireMonitor", () => {
  it("把概况草稿收成契约线格式：0（系统默认）的间隔与保留省略，持续 0 秒的规则不写 for_seconds", () => {
    expect(
      toWireMonitor({
        enabled: true,
        paths: ["html"],
        externalDeps: ["/opt/lib"],
        collect: { enabled: true, intervalSeconds: 30, metrics: ["cpu", "memory"], retentionDays: 0 },
        alerts: [{ metric: "cpu", op: ">", threshold: 0.9, forSeconds: 300 }, { metric: "up", op: "<", threshold: 1, forSeconds: 0 }],
      }),
    ).toEqual({
      enabled: true,
      paths: ["html"],
      external_deps: ["/opt/lib"],
      collect: { enabled: true, interval_seconds: 30, metrics: ["cpu", "memory"] },
      alerts: [{ metric: "cpu", op: ">", threshold: 0.9, for_seconds: 300 }, { metric: "up", op: "<", threshold: 1 }],
    });
    expect(toWireMonitor({ enabled: null, paths: [], externalDeps: [], collect: { enabled: false, intervalSeconds: 0, metrics: [], retentionDays: 0 }, alerts: [] })).toEqual({
      paths: [],
      external_deps: [],
      collect: { enabled: false, metrics: [] },
      alerts: [],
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
          monitor: { enabled: false, paths: [], externalDeps: [], collect: { enabled: false, intervalSeconds: 0, metrics: [], retentionDays: 0 }, alerts: [] },
        },
      },
    });
    await renderRoute("/hosts/local/services/web/monitoring", {
      servicesSource,
      accessSource: createTestFactSource({ ops: OPS }),
      settingSource: createTestSettingSource(),
    });
    const panel = await screen.findByRole("region", { name: "行为监视" });
    await userEvent.click(within(panel).getByRole("button", { name: "编辑监视配置" }));
    const switches = within(panel).getAllByRole("switch");
    const enabledSwitch = switches[0];
    const collectSwitch = switches[1];
    if (!enabledSwitch || !collectSwitch) throw new Error("expected monitor and collect switches");
    await userEvent.click(enabledSwitch);
    await userEvent.click(collectSwitch);
    // 间隔与保留的提示来自采集目录（系统设置给出的默认与上下限）
    expect(within(panel).getByText(/留空用系统默认 60 秒/)).toBeTruthy();
    await userEvent.type(within(panel).getByLabelText(/采集间隔/), "30");
    await userEvent.click(within(panel).getByRole("checkbox", { name: /CPU/ }));
    await userEvent.click(within(panel).getByRole("checkbox", { name: /重启次数/ }));
    await userEvent.click(within(panel).getByRole("button", { name: /添加规则/ }));
    await userEvent.type(within(panel).getByLabelText("阈值"), "0.9");
    await userEvent.type(within(panel).getByLabelText(/持续/), "300");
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
        collect: { enabled: true, interval_seconds: 30, metrics: ["cpu", "restarts"] },
        alerts: [{ metric: "cpu", op: ">", threshold: 0.9, for_seconds: 300 }],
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
          monitor: { enabled: true, paths: ["a"], externalDeps: [], collect: { enabled: false, intervalSeconds: 0, metrics: [], retentionDays: 0 }, alerts: [] },
        },
      },
    });
    await renderRoute("/hosts/local/services/web/monitoring", {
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
    await renderRoute("/hosts/local/services/web/monitoring", {
      servicesSource,
      accessSource: createTestFactSource({
        ops: { ...READS, "service.update": verdict(false, "write", "none", "no-rule") },
      }),
    });
    const panel = await screen.findByRole("region", { name: "行为监视" });
    await userEvent.click(within(panel).getByRole("button", { name: "编辑监视配置" }));
    expect(within(panel).getByRole("note").textContent).toContain(renderBackendText("zh-CN", { key: "reason.no-rule" }));
    expect(within(panel).getByRole("button", { name: /保存监视配置/ })).toHaveAttribute("aria-disabled", "true");
  });

  it("规则不合格时不能保存，写明第几条哪里不对；读不到采集目录的人只能看指标与规则", async () => {
    const servicesSource = createTestServicesSource({
      services: [service({ name: "web" })],
      details: { web: { monitor: { enabled: true, paths: [], externalDeps: [], collect: { enabled: true, intervalSeconds: 0, metrics: ["cpu"], retentionDays: 0 }, alerts: [{ metric: "cpu", op: ">", threshold: 1, forSeconds: 0 }] } } },
    });
    await renderRoute("/hosts/local/services/web/monitoring", { servicesSource, accessSource: createTestFactSource({ ops: OPS }), settingSource: createTestSettingSource() });
    const panel = await screen.findByRole("region", { name: "行为监视" });
    expect(within(panel).getByText("cpu > 1")).toBeTruthy();
    await userEvent.click(within(panel).getByRole("button", { name: "编辑监视配置" }));
    const threshold = within(panel).getByLabelText("阈值");
    await userEvent.clear(threshold);
    await userEvent.type(threshold, "abc");
    expect(within(panel).getByRole("button", { name: /保存监视配置/ })).toHaveAttribute("aria-disabled", "true");
    expect(within(panel).getAllByText("第 1 条规则：阈值要是数字。").length).toBeGreaterThan(0);
  });
  it("不是管理员（读不到采集目录）：指标与规则只读，加规则按钮写明原因", async () => {
    const servicesSource = createTestServicesSource({
      services: [service({ name: "web" })],
      details: { web: { monitor: { enabled: true, paths: [], externalDeps: [], collect: { enabled: true, intervalSeconds: 0, metrics: ["cpu"], retentionDays: 0 }, alerts: [] } } },
    });
    await renderRoute("/hosts/local/services/web/monitoring", { servicesSource, accessSource: createTestFactSource({ ops: { ...OPS, "service.monitor.catalog": verdict(false, "read", "none", "no-rule") } }), settingSource: createTestSettingSource() });
    const panel = await screen.findByRole("region", { name: "行为监视" });
    await userEvent.click(within(panel).getByRole("button", { name: "编辑监视配置" }));
    expect(within(panel).queryByRole("checkbox", { name: /内存/ })).toBeNull();
    expect(within(panel).getAllByText(/只有管理员能读指标目录/).length).toBeGreaterThan(0);
    expect(within(panel).getByRole("button", { name: /添加规则/ })).toHaveAttribute("aria-disabled", "true");
  });
});
