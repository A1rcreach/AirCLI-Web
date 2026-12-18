import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { createTestCertSource, siteCert } from "../certificates/testing";
import { createTestMonitorSource, finding } from "../monitoring/testing";
import { createTestAuditSource, decision } from "../audit/testing";
import { createTestGatewaySource, gatewayStatus, gatewaySite } from "../sites/testing";
import { createTestOverviewSource } from "./testing";
import { renderBackendText } from "../../i18n/backend-text";
import { createTestServicesSource, service } from "../services/testing";

const now = () => Math.floor(Date.now() / 1000);

describe("总览", () => {
  it("每张卡读自己的数据源；没有权限的卡写原因", async () => {
    await renderRoute("/overview", {
      accessSource: createTestFactSource({ ops: { "system.health": verdict(true), "gateway.status": verdict(true), "cert.list": verdict(true), "service.monitor.findings": verdict(false, "read", "none", "admin-required"), "audit.authz.list": verdict(true), "service.list": verdict(true) } }),
      servicesSource: createTestServicesSource({ services: [service({ name: "web" }), service({ name: "worker", phase: "failed" })] }),
      overviewSource: createTestOverviewSource({ operations: 42, failed: 2, unfinished: 1, auditRecords: 42, auditChain: "broken at seq 9" }),
      certSource: createTestCertSource([siteCert({ name: "api", notAfter: now() + 3 * 86400 }), siteCert({ name: "web", notAfter: now() + 90 * 86400 })]),
      monitorSource: createTestMonitorSource({ findings: [finding({})] }),
      auditSource: createTestAuditSource({ authz: [decision({ requestId: "r1", op: "service.restart", account: "zhu" })] }),
      gatewaySource: createTestGatewaySource({ status: gatewayStatus({ generation: 5, sandbox: "landlock ABI 6", sites: 3 }), sites: [gatewaySite({})] }),
    });
    const health = await screen.findByRole("region", { name: "主机代理" });
    expect(await within(health).findByText("执行审计哈希链异常：broken at seq 9")).toBeTruthy();
    const certs = screen.getByRole("region", { name: "证书" });
    expect(await within(certs).findByText(/最近到期：api/)).toBeTruthy();
    const monitor = screen.getByRole("region", { name: "主机发现" });
    expect(within(monitor).queryByText("未解决的警告")).toBeNull();
    expect(monitor.textContent).toContain(renderBackendText("zh-CN", { key: "reason.admin-required" }));
    const audit = screen.getByRole("region", { name: "最近的请求" });
    expect(await within(audit).findByText("service.restart")).toBeTruthy();
    const services = screen.getByRole("region", { name: "服务" });
    expect(await within(services).findByText("worker")).toBeTruthy();
    expect(within(services).getByText("需要处理")).toBeTruthy();
    expect(screen.queryByText(/等后端/)).toBeNull();
    const gateway = screen.getByRole("region", { name: "网关" });
    expect(await within(gateway).findByText("#5")).toBeTruthy();
    expect(within(gateway).getByText("运行中")).toBeTruthy();
    expect(within(gateway).getByText("Landlock ABI 6 · 3 个站点")).toBeTruthy();
  });

  it("网关卡：退避中写下次重试；沙箱不可用写原因；没有配置网关时写明", async () => {
    const backoff = gatewayStatus({ phase: "backoff", pid: 0, retryAt: now() + 20, restarts: 2 });
    const { unmount } = await renderRoute("/overview", { gatewaySource: createTestGatewaySource({ status: backoff }) });
    const gateway = await screen.findByRole("region", { name: "网关" });
    expect(await within(gateway).findByText("等待重试")).toBeTruthy();
    expect(within(gateway).getByText(/后自动重启|秒后自动重启/)).toBeTruthy();
    unmount();
    const none = await renderRoute("/overview", { gatewaySource: createTestGatewaySource({ status: gatewayStatus({ phase: "stopped", pid: 0, sandbox: "" }) }) });
    expect(await within(await screen.findByRole("region", { name: "网关" })).findByText(/网关不会启动/)).toBeTruthy();
    none.unmount();
    await renderRoute("/overview", { gatewaySource: createTestGatewaySource({ status: null }) });
    expect(await within(await screen.findByRole("region", { name: "网关" })).findByText(/没有配置网关/)).toBeTruthy();
  });
});
